export type EngineState = "idle" | "running" | "stopped" | "killed";
export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEvent {
  ts: number;
  level: LogLevel;
  event: string;
  message: string;
  data?: Record<string, unknown>;
}

export interface RuntimeConfig {
  pollIntervalMs: number;
  marketSlugPrefixes: string[];
  cheapBuyMin: number;
  cheapBuyMax: number;
  expensiveBuyMin: number;
  expensiveBuyMax: number;
  enableExpensiveHedge: boolean;
  hedgeMinFavoriteAsk: number;
  cheapOrderUsdc: number;
  expensiveOrderUsdc: number;
  maxSharesPerOrder: number;
  minutesBeforeCloseMin: number;
  minutesBeforeCloseMax: number;
  dryRun: boolean;
  maxDailySpendUsdc: number;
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

export interface TimeStatus {
  offsetMs: number;
  lastSyncedAt: number | null;
  lastRttMs: number | null;
  synced: boolean;
  source: string;
}

export interface MarketWatch {
  title: string;
  slug: string;
  minutesLeft: number;
  books: Array<{ outcome: string; bestBid: number | null; bestAsk: number | null }>;
}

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
