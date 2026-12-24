export type CoinStatus = "active" | "down" | "collapsed" | "unpriced";

export type CoinSource = "kabal" | "holdings";

export type Position = "sold" | "holding" | "held" | "unknown";

export type RugCheckSummary = {
  score: number | null;
  scoreNormalised: number | null;
  risks: string[];
  lpLockedPct: number | null;
};

export type CoinRecord = {
  mint: string;
  symbol: string;
  name: string | null;
  source: CoinSource;
  boughtAt: string | null;
  boughtAtMs: number | null;
  pairCreatedAt: string | null;
  pairCreatedAtMs: number | null;
  position: Position;
  solIn: string | null;
  held: string | null;
  entryMc: number | null;
  entryMcText: string | null;
  kabalMcNow: number | null;
  kabalMcNowText: string | null;
  mc: number | null;
  liq: number | null;
  vol24h: number | null;
  chg24h: number | null;
  dexId: string | null;
  quoteSymbol: string | null;
  pairUrl: string | null;
  pumpfunUrl: string;
  status: CoinStatus;
  note: string | null;
  rugcheck: RugCheckSummary | null;
};

export type KabalStats = {
  indexed: boolean;
  url: string;
  coinsFollowed: number | null;
  coinsOnRecord: number | null;
  coinsPerDay: number | null;
  medianSol: number | null;
  medianFirstSellSeconds: number | null;
  doubledBeforeHalvingPct: number | null;
  kabalAveragePct: number | null;
  holdingNow: number | null;
};

export type TraderProfile = {
  query: string;
  username: string | null;
  wallet: string;
  xUsername: string | null;
  followers: number | null;
  following: number | null;
  bio: string | null;
  profileImage: string | null;
  pumpfunFound: boolean;
};

export type SourceNote = {
  source: string;
  ok: boolean;
  detail: string;
};

export type XReceipt = {
  when: string;
  coin: string;
  mint: string;
  text: string;
  href: string;
  heldAtSnapshot: string | null;
  mcAtSnapshot: string | null;
  liqAtSnapshot: string | null;
};

export type LookupResult = {
  fetchedAt: string;
  profile: TraderProfile;
  kabal: KabalStats;
  coins: CoinRecord[];
  graphMints: string[];
  holdings: {
    tokenAccounts: number;
    nonzero: number;
    withDexPair: number;
  } | null;
  receipts: XReceipt[];
  notes: SourceNote[];
  coverage: string;
};

export type CompareResult = {
  fetchedAt: string;
  left: LookupResult;
  right: LookupResult;
};

export type LookupError = {
  error: string;
  query: string;
  fetchedAt: string;
};
