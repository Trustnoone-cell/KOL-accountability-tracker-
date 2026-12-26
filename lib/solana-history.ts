import { fetchJson, mapPool } from "./http";
import {
  TOKEN_2022_PROGRAM,
  TOKEN_PROGRAM,
  associatedTokenAddress,
} from "./solana-ata";
import { fetchMintHolding } from "./solana";
import {
  buildClassifiedTrade,
  classifyTradeSide,
  rawToUiAmount,
  type ClassifiedTrade,
} from "./timing-classify";

const RPCS = [
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
];

const SIGNATURE_PAGE = 100;
const MAX_SIGNATURES = 80;
const MAX_TRANSACTIONS = 40;
const TX_CONCURRENCY = 3;

type RpcError = { message?: string };

type SignatureRow = {
  signature: string;
  blockTime: number | null;
  err: unknown;
};

type TokenBalance = {
  accountIndex: number;
  mint?: string;
  owner?: string;
  uiTokenAmount?: {
    amount?: string;
    decimals?: number;
  };
};

type ParsedTx = {
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
  transaction?: {
    message?: {
      accountKeys?: Array<string | { pubkey?: string }>;
    };
  };
};

export type HistoryScan = {
  trades: ClassifiedTrade[];
  signaturesFound: number;
  transactionsParsed: number;
  tokenAccounts: string[];
  remainingBalance: number | null;
  remainingBalanceText: string | null;
  notes: string[];
};

async function rpcCall<T>(method: string, params: unknown[], timeoutMs: number): Promise<T> {
  let lastError: unknown;
  for (const rpc of RPCS) {
    try {
      const data = await fetchJson<T & { error?: RpcError }>(rpc, {
        method: "POST",
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        headers: { "Content-Type": "application/json" },
        timeoutMs,
        retries: 2,
      });
      if (data.error) {
        throw new Error(data.error.message ?? "Solana RPC error");
      }
      return data;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Solana RPC failed");
}

async function mintTokenProgram(mint: string): Promise<string | null> {
  try {
    const data = await rpcCall<{ result?: { value?: { owner?: string } | null } }>(
      "getAccountInfo",
      [mint, { encoding: "jsonParsed" }],
      8000,
    );
    return data.result?.value?.owner ?? null;
  } catch {
    return null;
  }
}

async function openTokenAccounts(wallet: string, mint: string): Promise<string[]> {
  try {
    const data = await rpcCall<{
      result?: { value?: Array<{ pubkey?: string }> };
    }>("getTokenAccountsByOwner", [wallet, { mint }, { encoding: "jsonParsed" }], 8000);
    return (data.result?.value ?? [])
      .map((row) => row.pubkey)
      .filter((value): value is string => Boolean(value));
  } catch {
    return [];
  }
}

async function signaturesFor(address: string): Promise<SignatureRow[]> {
  const rows: SignatureRow[] = [];
  let before: string | undefined;
  while (rows.length < MAX_SIGNATURES) {
    const config: { limit: number; before?: string } = {
      limit: Math.min(SIGNATURE_PAGE, MAX_SIGNATURES - rows.length),
    };
    if (before) config.before = before;
    const data = await rpcCall<{ result?: SignatureRow[] }>(
      "getSignaturesForAddress",
      [address, config],
      12000,
    );
    const page = data.result ?? [];
    rows.push(...page);
    if (page.length < config.limit) break;
    before = page[page.length - 1]?.signature;
    if (!before) break;
  }
  return rows;
}

function accountKey(value: string | { pubkey?: string } | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.pubkey ?? null;
}

function sumOwnerMint(
  rows: TokenBalance[] | undefined,
  wallet: string,
  mint: string,
): { raw: bigint; decimals: number } {
  let raw = 0n;
  let decimals = 0;
  for (const row of rows ?? []) {
    if (row.owner !== wallet || row.mint !== mint) continue;
    raw += BigInt(row.uiTokenAmount?.amount ?? "0");
    decimals = row.uiTokenAmount?.decimals ?? decimals;
  }
  return { raw, decimals };
}

async function fetchParsedTransaction(signature: string): Promise<ParsedTx | null> {
  const versions = [1, 0];
  let lastError: unknown;
  for (const version of versions) {
    try {
      const data = await rpcCall<{ result?: ParsedTx | null }>(
        "getTransaction",
        [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: version }],
        12000,
      );
      return data.result ?? null;
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : "";
      if (!message.includes("maxSupportedTransactionVersion")) break;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Transaction lookup failed");
}

function parseTrade(
  signature: string,
  tx: ParsedTx,
  wallet: string,
  mint: string,
  callMs: number,
): ClassifiedTrade | null {
  if (tx.meta?.err) return null;
  const timestampMs = (tx.blockTime ?? 0) * 1000;
  if (!timestampMs) return null;

  const pre = sumOwnerMint(tx.meta?.preTokenBalances, wallet, mint);
  const post = sumOwnerMint(tx.meta?.postTokenBalances, wallet, mint);
  const delta = post.raw - pre.raw;
  const side = classifyTradeSide(delta);
  if (!side) return null;

  const decimals = post.decimals || pre.decimals || 0;
  const keys = tx.transaction?.message?.accountKeys ?? [];
  const walletIndex = keys.findIndex((key) => accountKey(key) === wallet);
  let solChange: number | null = null;
  if (
    walletIndex >= 0 &&
    tx.meta?.preBalances?.[walletIndex] !== undefined &&
    tx.meta?.postBalances?.[walletIndex] !== undefined
  ) {
    solChange = (tx.meta.postBalances[walletIndex] - tx.meta.preBalances[walletIndex]) / 1e9;
  }

  const absRaw = delta < 0n ? -delta : delta;
  return buildClassifiedTrade({
    signature,
    timestampMs,
    side,
    tokenAmount: Math.abs(rawToUiAmount(delta, decimals)),
    tokenAmountRaw: absRaw.toString(),
    decimals,
    solChange,
    callMs,
  });
}

export async function scanWalletMintHistory(input: {
  wallet: string;
  mint: string;
  callMs: number;
}): Promise<HistoryScan> {
  const notes: string[] = [];
  const tokenAccounts = new Set<string>();
  const program = await mintTokenProgram(input.mint);
  const programs = program
    ? [program]
    : [TOKEN_2022_PROGRAM, TOKEN_PROGRAM];

  for (const tokenProgram of programs) {
    if (tokenProgram !== TOKEN_PROGRAM && tokenProgram !== TOKEN_2022_PROGRAM) continue;
    try {
      tokenAccounts.add(associatedTokenAddress(input.wallet, input.mint, tokenProgram));
    } catch (error) {
      notes.push(error instanceof Error ? error.message : "Could not derive the associated token account.");
    }
  }

  for (const account of await openTokenAccounts(input.wallet, input.mint)) {
    tokenAccounts.add(account);
  }

  const signatureMap = new Map<string, SignatureRow>();
  for (const account of tokenAccounts) {
    try {
      const rows = await signaturesFor(account);
      for (const row of rows) signatureMap.set(row.signature, row);
      notes.push(`Read ${rows.length} signatures from token account ${account}.`);
    } catch (error) {
      notes.push(
        `Token account ${account}: ${error instanceof Error ? error.message : "signature lookup failed."}`,
      );
    }
  }

  if (signatureMap.size === 0) {
    try {
      const walletRows = await signaturesFor(input.wallet);
      for (const row of walletRows) signatureMap.set(row.signature, row);
      notes.push(
        `No token-account signatures were found, so the ${walletRows.length} most recent wallet signatures were scanned instead.`,
      );
    } catch (error) {
      notes.push(error instanceof Error ? error.message : "Wallet signature lookup failed.");
    }
  }

  const signatures = [...signatureMap.values()]
    .filter((row) => !row.err)
    .sort((a, b) => (b.blockTime ?? 0) - (a.blockTime ?? 0))
    .slice(0, MAX_TRANSACTIONS);

  const parsed = await mapPool(signatures, TX_CONCURRENCY, async (row) => {
    try {
      const tx = await fetchParsedTransaction(row.signature);
      if (!tx) return null;
      return parseTrade(row.signature, tx, input.wallet, input.mint, input.callMs);
    } catch {
      return null;
    }
  });

  const trades = parsed
    .filter((row): row is ClassifiedTrade => Boolean(row))
    .sort((a, b) => a.timestampMs - b.timestampMs);

  let remainingBalance: number | null = 0;
  let remainingBalanceText: string | null = "0";
  try {
    const holding = await fetchMintHolding(input.wallet, input.mint);
    remainingBalance = holding?.amount ?? 0;
    remainingBalanceText = holding?.amountText ?? "0";
  } catch (error) {
    remainingBalance = null;
    remainingBalanceText = null;
    notes.push(error instanceof Error ? error.message : "Current balance lookup failed.");
  }

  return {
    trades,
    signaturesFound: signatureMap.size,
    transactionsParsed: signatures.length,
    tokenAccounts: [...tokenAccounts],
    remainingBalance,
    remainingBalanceText,
    notes,
  };
}
