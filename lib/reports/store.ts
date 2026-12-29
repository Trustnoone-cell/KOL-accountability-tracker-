import { mkdir, readFile, writeFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { blobsEnabled, deployContext, readEnv } from "./env.ts";
import type { StoredReport } from "./types.ts";

export type ReportStore = {
  getJSON<T>(key: string): Promise<T | null>;
  setJSON(key: string, value: unknown, opts?: { onlyIfNew?: boolean }): Promise<boolean>;
  getBytes(key: string): Promise<Uint8Array | null>;
  setBytes(key: string, value: Uint8Array, opts?: { onlyIfNew?: boolean }): Promise<boolean>;
  list(prefix: string): Promise<string[]>;
};

function safeKey(key: string): string {
  if (!key || key.startsWith("/") || key.includes("..") || key.includes("\\")) {
    throw new Error("Invalid storage key");
  }
  return key;
}

class MemoryReportStore implements ReportStore {
  private json = new Map<string, unknown>();
  private bytes = new Map<string, Uint8Array>();

  async getJSON<T>(key: string): Promise<T | null> {
    const value = this.json.get(safeKey(key));
    return value === undefined ? null : (value as T);
  }

  async setJSON(key: string, value: unknown, opts?: { onlyIfNew?: boolean }): Promise<boolean> {
    const safe = safeKey(key);
    if (opts?.onlyIfNew && (this.json.has(safe) || this.bytes.has(safe))) return false;
    this.json.set(safe, value);
    return true;
  }

  async getBytes(key: string): Promise<Uint8Array | null> {
    return this.bytes.get(safeKey(key)) ?? null;
  }

  async setBytes(key: string, value: Uint8Array, opts?: { onlyIfNew?: boolean }): Promise<boolean> {
    const safe = safeKey(key);
    if (opts?.onlyIfNew && (this.json.has(safe) || this.bytes.has(safe))) return false;
    this.bytes.set(safe, value);
    return true;
  }

  async list(prefix: string): Promise<string[]> {
    const keys = [...this.json.keys(), ...this.bytes.keys()];
    return keys.filter((key) => key.startsWith(prefix)).sort();
  }
}

class FileReportStore implements ReportStore {
  private root: string;

  constructor(root: string) {
    this.root = root;
  }

  private filePath(key: string): string {
    return path.join(this.root, safeKey(key));
  }

  private async ensureParent(filePath: string): Promise<void> {
    await mkdir(path.dirname(filePath), { recursive: true });
  }

  async getJSON<T>(key: string): Promise<T | null> {
    try {
      const text = await readFile(this.filePath(key), "utf8");
      return JSON.parse(text) as T;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async setJSON(key: string, value: unknown, opts?: { onlyIfNew?: boolean }): Promise<boolean> {
    const filePath = this.filePath(key);
    await this.ensureParent(filePath);
    try {
      await writeFile(filePath, JSON.stringify(value), { flag: opts?.onlyIfNew ? "wx" : "w" });
      return true;
    } catch (error) {
      if (opts?.onlyIfNew && (error as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw error;
    }
  }

  async getBytes(key: string): Promise<Uint8Array | null> {
    try {
      return await readFile(this.filePath(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async setBytes(key: string, value: Uint8Array, opts?: { onlyIfNew?: boolean }): Promise<boolean> {
    const filePath = this.filePath(key);
    await this.ensureParent(filePath);
    try {
      await writeFile(filePath, value, { flag: opts?.onlyIfNew ? "wx" : "w" });
      return true;
    } catch (error) {
      if (opts?.onlyIfNew && (error as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw error;
    }
  }

  async list(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    async function walk(dir: string, rel: string): Promise<void> {
      let entries: string[] = [];
      try {
        entries = await readdir(dir);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
        throw error;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry);
        const nextRel = rel ? `${rel}/${entry}` : entry;
        const info = await stat(full);
        if (info.isDirectory()) await walk(full, nextRel);
        else keys.push(nextRel);
      }
    }
    await walk(this.root, "");
    return keys.filter((key) => key.startsWith(prefix)).sort();
  }
}

class BlobReportStore implements ReportStore {
  private store: ReturnType<typeof getStore>;

  constructor(store: ReturnType<typeof getStore>) {
    this.store = store;
  }

  async getJSON<T>(key: string): Promise<T | null> {
    const value = await this.store.get(safeKey(key), { type: "json", consistency: "strong" });
    return (value as T | null) ?? null;
  }

  async setJSON(key: string, value: unknown, opts?: { onlyIfNew?: boolean }): Promise<boolean> {
    const result = await this.store.setJSON(safeKey(key), value, { onlyIfNew: opts?.onlyIfNew });
    return result.modified;
  }

  async getBytes(key: string): Promise<Uint8Array | null> {
    const value = await this.store.get(safeKey(key), { type: "arrayBuffer", consistency: "strong" });
    return value ? new Uint8Array(value) : null;
  }

  async setBytes(key: string, value: Uint8Array, opts?: { onlyIfNew?: boolean }): Promise<boolean> {
    const copy = new ArrayBuffer(value.byteLength);
    new Uint8Array(copy).set(value);
    const result = await this.store.set(safeKey(key), copy, { onlyIfNew: opts?.onlyIfNew });
    return result.modified;
  }

  async list(prefix: string): Promise<string[]> {
    const { blobs } = await this.store.list({ prefix });
    return blobs.map((blob) => blob.key).sort();
  }
}

function blobStoreName(): string {
  const context = deployContext();
  if (context === "production") return "kol-wallet-reports-prod";
  const deployId = (readEnv("DEPLOY_ID") ?? "local").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24);
  return `kol-wallet-reports-${context}-${deployId}`.slice(0, 64);
}

let memoryStore: MemoryReportStore | null = null;
let cachedStore: ReportStore | null = null;

export function createMemoryStore(): ReportStore {
  return new MemoryReportStore();
}

export function getReportStore(): ReportStore {
  if (cachedStore) return cachedStore;
  if (process.env.REPORT_STORE === "memory") {
    memoryStore ??= new MemoryReportStore();
    cachedStore = memoryStore;
    return cachedStore;
  }
  if (blobsEnabled()) {
    cachedStore = new BlobReportStore(getStore({ name: blobStoreName(), consistency: "strong" }));
    return cachedStore;
  }
  const root = path.join(process.cwd(), ".data", "reports");
  cachedStore = new FileReportStore(root);
  return cachedStore;
}

export function resetReportStoreForTests(): void {
  cachedStore = null;
  memoryStore = null;
}

export async function listReports(store: ReportStore): Promise<StoredReport[]> {
  const keys = await store.list("reports/");
  const reports: StoredReport[] = [];
  for (const key of keys) {
    if (!key.endsWith(".json")) continue;
    const report = await store.getJSON<StoredReport>(key);
    if (report) reports.push(report);
  }
  reports.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return reports;
}
