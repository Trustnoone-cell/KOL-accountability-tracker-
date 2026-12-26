const TWITTER_EPOCH_MS = 1288834974657n;

const STATUS_PATTERNS = [
  /(?:x|twitter)\.com\/(?:i\/)?(?:[^/\s]+\/)?status(?:es)?\/(\d{5,25})/i,
  /(?:mobile\.)?(?:x|twitter)\.com\/i\/status\/(\d{5,25})/i,
];

export type SnowflakeParse = {
  id: string;
  timestampMs: number;
  iso: string;
};

export function snowflakeToUtcMs(id: string | bigint): number {
  const value = typeof id === "bigint" ? id : BigInt(id);
  if (value <= 0n) {
    throw new Error("X status ID must be a positive integer.");
  }
  return Number((value >> 22n) + TWITTER_EPOCH_MS);
}

export function extractStatusId(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^\d{5,25}$/.test(value)) return value;
  for (const pattern of STATUS_PATTERNS) {
    const match = value.match(pattern);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function parseSnowflakeTimestamp(raw: string): SnowflakeParse | null {
  const id = extractStatusId(raw);
  if (!id) return null;
  try {
    const timestampMs = snowflakeToUtcMs(id);
    if (!Number.isFinite(timestampMs) || timestampMs < Number(TWITTER_EPOCH_MS)) return null;
    return { id, timestampMs, iso: new Date(timestampMs).toISOString() };
  } catch {
    return null;
  }
}

export function parseCallTimestamp(raw: string): {
  timestampMs: number;
  iso: string;
  source: "snowflake" | "manual";
  statusId: string | null;
} | null {
  const value = raw.trim();
  if (!value) return null;

  const snowflake = parseSnowflakeTimestamp(value);
  if (snowflake) {
    return {
      timestampMs: snowflake.timestampMs,
      iso: snowflake.iso,
      source: "snowflake",
      statusId: snowflake.id,
    };
  }

  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 1e11) {
    return {
      timestampMs: numeric,
      iso: new Date(numeric).toISOString(),
      source: "manual",
      statusId: null,
    };
  }
  if (Number.isFinite(numeric) && numeric > 1e9 && numeric < 1e11) {
    const timestampMs = numeric * 1000;
    return {
      timestampMs,
      iso: new Date(timestampMs).toISOString(),
      source: "manual",
      statusId: null,
    };
  }

  const localUtc = value.match(
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z| UTC)?$/i,
  );
  if (localUtc) {
    const iso = `${localUtc[1]}T${localUtc[2]}:${localUtc[3] ?? "00"}.000Z`;
    const timestampMs = Date.parse(iso);
    if (!Number.isNaN(timestampMs)) {
      return { timestampMs, iso: new Date(timestampMs).toISOString(), source: "manual", statusId: null };
    }
  }

  const parsed = Date.parse(value);
  if (!Number.isNaN(parsed)) {
    return {
      timestampMs: parsed,
      iso: new Date(parsed).toISOString(),
      source: "manual",
      statusId: null,
    };
  }

  return null;
}
