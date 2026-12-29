import { fetchJson } from "../http.ts";

const RPCS = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"];

type RpcError = { message?: string };

type TokenBalance = {
  mint?: string;
  owner?: string;
};

type AccountKey = string | { pubkey?: string; signer?: boolean };

type ParsedTx = {
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
  transaction?: {
    message?: {
      accountKeys?: AccountKey[];
    };
  };
};

export type VerifiedTransaction = {
  signature: string;
  blockTime: number | null;
  walletInvolved: boolean;
  mintInvolved: boolean;
  signers: string[];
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
        retries: 1,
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

function accountKeys(tx: ParsedTx): string[] {
  return (tx.transaction?.message?.accountKeys ?? [])
    .map((key) => (typeof key === "string" ? key : key.pubkey))
    .filter((key): key is string => Boolean(key));
}

function transactionSigners(tx: ParsedTx): string[] {
  const keys = tx.transaction?.message?.accountKeys ?? [];
  const flagged = keys
    .filter((key): key is { pubkey?: string; signer?: boolean } => typeof key !== "string")
    .filter((key) => key.signer && key.pubkey)
    .map((key) => key.pubkey as string);
  if (flagged.length) return [...new Set(flagged)];
  const first = accountKeys(tx)[0];
  return first ? [first] : [];
}

function tokenRows(tx: ParsedTx): TokenBalance[] {
  return [...(tx.meta?.preTokenBalances ?? []), ...(tx.meta?.postTokenBalances ?? [])];
}

export function inspectTransaction(
  signature: string,
  tx: ParsedTx | null,
  wallet: string,
  mint: string,
): VerifiedTransaction {
  if (!tx) {
    throw new Error(`Transaction ${signature} was not found on Solana.`);
  }
  if (tx.meta?.err) {
    throw new Error(`Transaction ${signature} failed on-chain and cannot be used as evidence.`);
  }
  const keys = accountKeys(tx);
  const tokens = tokenRows(tx);
  const walletInvolved = keys.includes(wallet) || tokens.some((row) => row.owner === wallet);
  const mintInvolved = keys.includes(mint) || tokens.some((row) => row.mint === mint);
  if (!mintInvolved) {
    throw new Error(`Transaction ${signature} does not involve the reported coin contract.`);
  }
  return {
    signature,
    blockTime: tx.blockTime ?? null,
    walletInvolved,
    mintInvolved,
    signers: transactionSigners(tx),
  };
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

export async function verifyTransaction(
  signature: string,
  wallet: string,
  mint: string,
): Promise<VerifiedTransaction> {
  const tx = await fetchParsedTransaction(signature);
  return inspectTransaction(signature, tx, wallet, mint);
}

export async function verifyTransactions(
  signatures: string[],
  wallet: string,
  mint: string,
): Promise<VerifiedTransaction[]> {
  const verified: VerifiedTransaction[] = [];
  for (const signature of signatures) {
    verified.push(await verifyTransaction(signature, wallet, mint));
  }
  return verified;
}
