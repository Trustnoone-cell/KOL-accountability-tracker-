import { isSolanaAddress } from "./format";
import { fetchJsonAllow404, fetchText, HttpError } from "./http";

export type PumpUser = {
  address: string;
  username: string | null;
  followers: number | null;
  following: number | null;
  bio: string | null;
  x_username: string | null;
  profile_image: string | null;
  canonical_svm_wallet: string | null;
};

const PUMP_HEADERS = {
  Origin: "https://pump.fun",
  Referer: "https://pump.fun/",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

function unescapePayload(html: string): string {
  return html.replace(/\\"/g, '"').replace(/\\n/g, "\n");
}

function extractJsonString(html: string, key: string): string | null {
  const match = html.match(new RegExp(`"${key}":"([^"]*)"`));
  return match ? match[1] : null;
}

function extractJsonNumber(html: string, key: string): number | null {
  const match = html.match(new RegExp(`"${key}":(\\d+)`));
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

function parseServerUser(html: string): PumpUser | null {
  const marker = '"serverUser":{';
  const start = html.indexOf(marker);
  if (start < 0) return null;
  const slice = html.slice(start, start + 2500);
  const wallet =
    extractJsonString(slice, "canonical_svm_wallet") ?? extractJsonString(slice, "address");
  if (!wallet || !isSolanaAddress(wallet)) return null;
  const xUsername = extractJsonString(slice, "x_username");
  const username = extractJsonString(slice, "username");
  return {
    address: wallet,
    username: username && username !== "Username" ? username : null,
    followers: extractJsonNumber(slice, "followers"),
    following: extractJsonNumber(slice, "following"),
    bio: extractJsonString(slice, "bio"),
    x_username: xUsername && xUsername !== "null" ? xUsername : null,
    profile_image: extractJsonString(slice, "profile_image"),
    canonical_svm_wallet: wallet,
  };
}

async function fetchPumpUserFromProfilePage(id: string): Promise<PumpUser | null> {
  const url = `https://pump.fun/profile/${encodeURIComponent(id)}`;
  try {
    const raw = await fetchText(url, {
      timeoutMs: 15000,
      retries: 1,
      accept: "text/html",
      headers: PUMP_HEADERS,
    });
    return parseServerUser(unescapePayload(raw));
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
}

export async function fetchPumpUser(id: string): Promise<PumpUser | null> {
  const url = `https://frontend-api-v3.pump.fun/users/${encodeURIComponent(id)}`;
  try {
    const apiUser = await fetchJsonAllow404<PumpUser>(url, {
      timeoutMs: 8000,
      retries: 1,
      headers: PUMP_HEADERS,
    });
    if (apiUser) return apiUser;
  } catch {
    // The public frontend API sometimes returns 403 to server-side clients.
  }

  return fetchPumpUserFromProfilePage(id);
}
