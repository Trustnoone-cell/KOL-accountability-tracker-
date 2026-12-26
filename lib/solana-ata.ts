import { createHash } from "node:crypto";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const P = (1n << 255n) - 19n;
const D = mod(-121665n * pow(121666n, P - 2n));

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const ASSOCIATED_TOKEN_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";

function mod(value: bigint, modulus = P): bigint {
  const remainder = value % modulus;
  return remainder >= 0n ? remainder : remainder + modulus;
}

function pow(base: bigint, exp: bigint, modulus = P): bigint {
  let result = 1n;
  let next = mod(base, modulus);
  let power = exp;
  while (power > 0n) {
    if (power & 1n) result = mod(result * next, modulus);
    next = mod(next * next, modulus);
    power >>= 1n;
  }
  return result;
}

export function decodeBase58(value: string): Buffer {
  let total = 0n;
  for (const char of value) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error("Invalid base58 value.");
    total = total * 58n + BigInt(index);
  }
  let hex = total.toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  const bytes = Buffer.from(total === 0n ? "" : hex, "hex");
  let pad = 0;
  for (const char of value) {
    if (char === "1") pad += 1;
    else break;
  }
  return Buffer.concat([Buffer.alloc(pad), bytes]);
}

export function encodeBase58(bytes: Buffer): string {
  let total = 0n;
  for (const byte of bytes) total = total * 256n + BigInt(byte);
  let out = "";
  while (total > 0n) {
    out = ALPHABET[Number(total % 58n)] + out;
    total /= 58n;
  }
  for (const byte of bytes) {
    if (byte === 0) out = `1${out}`;
    else break;
  }
  return out || "1";
}

function isOnCurve(bytes: Buffer): boolean {
  const buf = Buffer.from(bytes);
  const sign = (buf[31] & 0x80) !== 0;
  buf[31] &= 0x7f;
  let y = 0n;
  for (let i = 31; i >= 0; i -= 1) y = (y << 8n) + BigInt(buf[i]);
  if (y >= P) return false;
  const y2 = mod(y * y);
  const u = mod(y2 - 1n);
  const v = mod(D * y2 + 1n);
  const x2 = mod(u * pow(v, P - 2n));
  if (x2 === 0n) return !sign;
  let x = pow(x2, (P + 3n) / 8n);
  if (mod(x * x - x2) !== 0n) {
    x = mod(x * pow(2n, (P - 1n) / 4n));
  }
  return mod(x * x - x2) === 0n;
}

export function findProgramAddress(seeds: Buffer[], programId: string): string {
  const programBytes = decodeBase58(programId);
  for (let nonce = 255; nonce >= 0; nonce -= 1) {
    const hash = createHash("sha256");
    for (const seed of seeds) hash.update(seed);
    hash.update(Buffer.from([nonce]));
    hash.update(programBytes);
    hash.update("ProgramDerivedAddress");
    const digest = hash.digest();
    if (!isOnCurve(digest)) return encodeBase58(digest);
  }
  throw new Error("Could not derive a program address.");
}

export function associatedTokenAddress(wallet: string, mint: string, tokenProgram: string): string {
  return findProgramAddress(
    [decodeBase58(wallet), decodeBase58(tokenProgram), decodeBase58(mint)],
    ASSOCIATED_TOKEN_PROGRAM,
  );
}
