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
  orderSizeMode: "fixed" | "percent";
  cheapOrderPct: number;
  expensiveOrderPct: number;
  maxSharesPerOrder: number;
  bankrollUsdc: number;
  currency: string;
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
  cheapOrders: number;
  hedgeOrders: number;
  usdcDeployed: number;
  potentialPayout: number;
  netPnlUsdc: number;
  totalReturnedUsdc: number;
  openExposureUsdc: number;
  openPotentialPayout: number;
  bankrollRemainingUsdc: number;
  spentTodayUsdc: number;
  trackedKeys: number;
  serverTime: number;
}

export interface SettledLeg {
  outcome: string;
  kind: "cheap" | "expensive";
  shares: number;
  cost: number;
  won: boolean;
  payout: number;
  pnl: number;
}

export interface SettledWindow {
  at: number;
  slug: string;
  title: string;
  asset: string;
  winningOutcome: string;
  legs: SettledLeg[];
  staked: number;
  returned: number;
  net: number;
}

export interface PnlView {
  netPnl: number;
  realizedReturnPct: number;
  wins: number;
  losses: number;
  winRate: number;
  totalStaked: number;
  totalReturned: number;
  settledWindowsCount: number;
  openStaked: number;
  openLegs: number;
  openWindows: number;
  best: number;
  worst: number;
}

export interface PnlPoint {
  t: number;
  net: number;
}

export interface PnlSnapshot {
  pnl: PnlView;
  settledWindows: SettledWindow[];
  pnlTimeline: PnlPoint[];
}

export interface TimeStatus {
  offsetMs: number;
  lastSyncedAt: number | null;
  lastRttMs: number | null;
  synced: boolean;
  source: string;
}

export interface BookView {
  outcome: string;
  bestBid: number | null;
  bestAsk: number | null;
  role: "underdog" | "favorite" | null;
}

export interface MarketWatch {
  title: string;
  slug: string;
  minutesLeft: number;
  windowStart: number;
  windowEnd: number;
  books: BookView[];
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
