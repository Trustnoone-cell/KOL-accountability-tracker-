import { isSolanaAddress } from "../format.ts";

export const REVIEW_THRESHOLD = 5;
export const MAX_SCREENSHOTS = 3;
export const MAX_SCREENSHOT_BYTES = 1_500_000;
export const MAX_TRANSACTIONS = 5;
export const MIN_PROMISED_CHARS = 20;
export const MAX_PROMISED_CHARS = 4000;

const SIGNATURE_RE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;
const SECRET_HINTS =
  /\b(seed phrase|recovery phrase|secret phrase|mnemonic|private key|secret key|wallet seed)\b/i;

export type ImageKind = "image/jpeg" | "image/png" | "image/webp";

export function normalizeAddress(raw: string): string | null {
  const value = raw.trim();
  return isSolanaAddress(value) ? value : null;
}

export function isSolanaSignature(value: string): boolean {
  return SIGNATURE_RE.test(value);
}

export function extractTransactionSignature(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (isSolanaSignature(value)) return value;

  const patterns = [
    /(?:solscan\.io\/tx\/)([1-9A-HJ-NP-Za-km-z]{64,90})/i,
    /(?:explorer\.solana\.com\/tx\/)([1-9A-HJ-NP-Za-km-z]{64,90})/i,
    /(?:solana\.fm\/tx\/)([1-9A-HJ-NP-Za-km-z]{64,90})/i,
    /(?:xray\.helius\.xyz\/tx\/)([1-9A-HJ-NP-Za-km-z]{64,90})/i,
    /(?:solanabeach\.io\/transaction\/)([1-9A-HJ-NP-Za-km-z]{64,90})/i,
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match?.[1] && isSolanaSignature(match[1])) return match[1];
  }
  return null;
}

export function parseTransactionInputs(raw: string): { signatures: string[]; invalid: string[] } {
  const parts = raw
    .split(/[\s,]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const signatures: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const signature = extractTransactionSignature(part);
    if (!signature) {
      invalid.push(part);
      continue;
    }
    if (seen.has(signature)) continue;
    seen.add(signature);
    signatures.push(signature);
  }
  return { signatures, invalid };
}

function looksLikeByteArraySecret(text: string): boolean {
  const numbers = text.match(/\d{1,3}/g) ?? [];
  if (numbers.length < 64) return false;
  let run = 0;
  for (const value of numbers) {
    const n = Number(value);
    if (n >= 0 && n <= 255) {
      run += 1;
      if (run >= 64) return true;
    } else {
      run = 0;
    }
  }
  return false;
}

export function looksLikeSecretMaterial(text: string): boolean {
  if (SECRET_HINTS.test(text)) return true;
  if (looksLikeByteArraySecret(text)) return true;
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const lengths = new Set([12, 15, 18, 21, 24]);
  if (lengths.has(words.length) && words.every((word) => word.length >= 3 && word.length <= 8)) {
    return true;
  }
  for (let i = 0; i <= words.length - 12; i += 1) {
    const slice = words.slice(i, i + 12);
    if (slice.every((word) => word.length >= 3 && word.length <= 8)) {
      const unique = new Set(slice);
      if (unique.size >= 10) return true;
    }
  }
  return false;
}

export function detectImageKind(bytes: Uint8Array): ImageKind | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export function clientIp(request: Request): string {
  const nf = request.headers.get("x-nf-client-connection-ip");
  if (nf?.trim()) return nf.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

export function requestOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!host) return false;
  if (!origin) {
    const referer = request.headers.get("referer");
    if (!referer) return false;
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function cookieValue(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function serializeCookie(
  name: string,
  value: string,
  opts: { maxAge: number; httpOnly?: boolean; secure?: boolean },
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${opts.maxAge}`,
    "SameSite=Strict",
  ];
  if (opts.httpOnly !== false) parts.push("HttpOnly");
  if (opts.secure !== false) parts.push("Secure");
  return parts.join("; ");
}

export function requestIsHttps(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}
