export type TradeSide = "BUY" | "SELL";

export interface GammaMarket {
  question: string;
  conditionId: string;
  slug: string;
  clobTokenIds: string;
  outcomes: string;
  negRisk: boolean;
  orderPriceMinTickSize: number;
  active: boolean;
  closed: boolean;
}

export interface UpDownEvent {
  title: string;
  slug: string;
  market: GammaMarket;
  windowStart: number;
  windowEnd: number;
}

export interface TokenBook {
  tokenId: string;
  outcome: string;
  outcomeIndex: number;
  bestBid: number | null;
  bestAsk: number | null;
}

export interface TradeOpportunity {
  kind: "cheap" | "expensive";
  event: UpDownEvent;
  token: TokenBook;
  price: number;
  size: number;
  tickSize: string;
  negRisk: boolean;
}

export interface OrderResult {
  dryRun: boolean;
  tokenId: string;
  side: TradeSide;
  price: number;
  size: number;
  response?: unknown;
}

export interface OrderBook {
  bids?: Array<{ price: string }>;
  asks?: Array<{ price: string }>;
}

/** Strategy/timing knobs that can be changed at runtime from the UI. */
export interface RuntimeConfig {
  pollIntervalMs: number;
  marketSlugPrefixes: string[];
  cheapBuyMin: number;
  cheapBuyMax: number;
  expensiveBuyMin: number;
  expensiveBuyMax: number;
  enableExpensiveHedge: boolean;
  /** Only post the hedge leg when the favorite's best ask is at/above this. */
  hedgeMinFavoriteAsk: number;
  cheapOrderUsdc: number;
  expensiveOrderUsdc: number;
  maxSharesPerOrder: number;
  minutesBeforeCloseMin: number;
  minutesBeforeCloseMax: number;
  dryRun: boolean;
  /** Hard cap on USDC committed per UTC day; 0 disables the cap. */
  maxDailySpendUsdc: number;
}

export type EngineState = "idle" | "running" | "stopped" | "killed";

export interface PlacedOrderRecord {
  id: string;
  ts: number;
  kind: "cheap" | "expensive";
  market: string;
  slug: string;
  outcome: string;
  tokenId: string;
  price: number;
  size: number;
  notionalUsdc: number;
  dryRun: boolean;
  status: "placed" | "failed";
  error?: string;
}

export interface EngineStatus {
  state: EngineState;
  dryRun: boolean;
  startedAt: number | null;
  lastScanAt: number | null;
  activeMarkets: number;
  ordersPlaced: number;
  ordersFailed: number;
  spentTodayUsdc: number;
  trackedKeys: number;
  serverTime: number;
}

export interface MarketWatch {
  title: string;
  slug: string;
  minutesLeft: number;
  books: Array<{ outcome: string; bestBid: number | null; bestAsk: number | null }>;
}

export interface Position {
  tokenId: string;
  outcome: string;
  title: string;
  size: number;
  avgPrice: number;
  curPrice: number;
  value: number;
  pnl: number;
}

export interface PositionsSummary {
  fetchedAt: number;
  address: string | null;
  positions: Position[];
  totalValue: number;
  totalPnl: number;
  available: boolean;
  note?: string;
}
