import { fetchJson } from "./http";

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const RPCS = [
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
];

type TokenAmount = {
  uiAmount: number | null;
  uiAmountString?: string;
};

type ParsedAccount = {
  account: {
    data: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: TokenAmount;
        };
      };
    };
  };
};

type RpcResponse = {
  result?: { value?: ParsedAccount[] };
  error?: { message?: string };
};

export type Holding = {
  mint: string;
  amount: number;
  amountText: string;
};

async function rpcTokenAccounts(wallet: string, programId: string): Promise<ParsedAccount[]> {
  let lastError: unknown;
  for (const rpc of RPCS) {
    try {
      const body = JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTokenAccountsByOwner",
        params: [wallet, { programId }, { encoding: "jsonParsed" }],
      });
      const data = await fetchJson<RpcResponse>(rpc, {
        method: "POST",
        body,
        headers: { "Content-Type": "application/json" },
        timeoutMs: 20000,
        retries: 1,
      });
      if (data.error) {
        throw new Error(data.error.message ?? "Solana RPC error");
      }
      return data.result?.value ?? [];
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Solana RPC failed");
}

export async function fetchHoldings(wallet: string): Promise<{
  tokenAccounts: number;
  holdings: Holding[];
}> {
  const [spl, token2022] = await Promise.all([
    rpcTokenAccounts(wallet, TOKEN_PROGRAM),
    rpcTokenAccounts(wallet, TOKEN_2022_PROGRAM),
  ]);
  const accounts = [...spl, ...token2022];
  const byMint = new Map<string, Holding>();

  for (const account of accounts) {
    const info = account.account.data.parsed?.info;
    const mint = info?.mint;
    const amount = info?.tokenAmount?.uiAmount ?? 0;
    if (!mint || amount <= 0) continue;
    const prev = byMint.get(mint);
    const nextAmount = (prev?.amount ?? 0) + amount;
    byMint.set(mint, {
      mint,
      amount: nextAmount,
      amountText: nextAmount.toLocaleString("en-US", { maximumFractionDigits: 6 }),
    });
  }

  return {
    tokenAccounts: accounts.length,
    holdings: [...byMint.values()],
  };
}
