import { normalizeRuntimeConfig } from "./config.js";
import type { BotConfig } from "./config.js";
import { Logger } from "./logger.js";
import { MarketScanner } from "./market-scanner.js";
import { fetchPositions } from "./positions.js";
import { fetchResolutions } from "./resolutions.js";
import { findOpportunities, pickFavoriteToken, pickReverseToken } from "./strategy.js";
import { TimeSync } from "./time-sync.js";
import { Trader } from "./trader.js";
import type {
  EngineState,
  EngineStatus,
  MarketWatch,
  PlacedOrderRecord,
  PnlPoint,
  PnlSnapshot,
  PnlView,
  PositionsSummary,
  RuntimeConfig,
  SettledLeg,
  SettledWindow,
  TokenBook,
  TradeOpportunity,
  UpDownEvent,
} from "./types.js";

const HISTORY_LIMIT = 1000;
const KEY_RETENTION_SECONDS = 30 * 60;
const MAX_SETTLED = 60;
const MAX_TIMELINE = 240;
const MAX_POSITIONS = 500;
const SETTLE_INTERVAL_MS = 20_000;
const SETTLE_GRACE_MS = 45_000;

function utcDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function assetFromSlug(slug: string): string {
  const l = slug.toLowerCase();
  if (l.startsWith("btc")) return "BTC";
  if (l.startsWith("eth")) return "ETH";
  return (l.split("-")[0] || "?").toUpperCase();
}

function parseOutcomes(event: UpDownEvent): string[] {
  try {
    const arr = JSON.parse(event.market.outcomes) as unknown[];
    return Array.isArray(arr) ? arr.map((o) => String(o)) : [];
  } catch {
    return [];
  }
}

interface PositionLeg {
  outcome: string;
  outcomeIndex: number;
  kind: "cheap" | "expensive";
  shares: number;
  cost: number;
}

interface PositionGroup {
  slug: string;
  title: string;
  asset: string;
  windowEnd: number;
  outcomes: string[];
  legs: Map<number, PositionLeg>;
  settled: boolean;
}

export class Engine {
  private state: EngineState = "idle";
  private runtime: RuntimeConfig;
  private timer: NodeJS.Timeout | null = null;
  private readonly settleTimer: NodeJS.Timeout;
  private ticking = false;
  private settling = false;
  private bankrollWarned = false;

  /** placed price-level key -> the window end (seconds) it belongs to. */
  private readonly tradedKeys = new Map<string, number>();
  private readonly history: PlacedOrderRecord[] = [];
  private lastWatch: MarketWatch[] = [];

  private startedAt: number | null = null;
  private lastScanAt: number | null = null;
  private ordersPlaced = 0;
  private ordersFailed = 0;
  private cheapOrders = 0;
  private hedgeOrders = 0;
  private usdcDeployed = 0;
  private potentialPayout = 0;
  private orderSeq = 0;
  private dailySpend = { date: "", usdc: 0 };

  // PnL / settlement
  private readonly positions = new Map<string, PositionGroup>();
  private settledWindows: SettledWindow[] = [];
  private pnlTimeline: PnlPoint[] = [];
  private readonly pnl = {
    netPnl: 0,
    wins: 0,
    losses: 0,
    totalStaked: 0,
    totalReturned: 0,
    settledCount: 0,
    best: 0,
    worst: 0,
  };

  constructor(
    private readonly config: BotConfig,
    runtime: RuntimeConfig,
    private readonly logger: Logger,
    private readonly time: TimeSync,
    private readonly scanner: MarketScanner,
    private readonly trader: Trader,
  ) {
    this.runtime = runtime;
    // Settlement runs continuously (even while stopped) so held positions still
    // resolve into realized PnL once their window closes.
    this.settleTimer = setInterval(() => void this.settleDuePositions(), SETTLE_INTERVAL_MS);
    if (this.settleTimer.unref) this.settleTimer.unref();
  }

  static create(config: BotConfig, runtime: RuntimeConfig, logger: Logger): Engine {
    const time = new TimeSync(config.clobHost);
    const scanner = new MarketScanner(config, time);
    const trader = new Trader(config);
    return new Engine(config, runtime, logger, time, scanner, trader);
  }

  // ----- lifecycle ---------------------------------------------------------

  start(): void {
    if (this.state === "running") return;
    this.state = "running";
    this.startedAt = Date.now();
    this.bankrollWarned = false;
    this.logger.info("engine.started", "Reverse bot started", {
      dryRun: this.runtime.dryRun,
      bankroll: this.runtime.bankrollUsdc,
      markets: this.runtime.marketSlugPrefixes,
      pollMs: this.runtime.pollIntervalMs,
    });
    this.scheduleTick(0);
  }

  stop(): void {
    if (this.state !== "running") return;
    this.state = "stopped";
    this.clearTimer();
    this.lastWatch = [];
    this.logger.info("engine.stopped", "Reverse bot stopped");
  }

  /** Emergency stop — halt all order posting immediately. */
  kill(): void {
    this.state = "killed";
    this.clearTimer();
    this.lastWatch = [];
    this.logger.error("engine.killed", "KILL SWITCH — all order posting halted");
  }

  /** Clear session counters, dedup and PnL so the bot re-posts from scratch. */
  reset(): void {
    this.tradedKeys.clear();
    this.history.length = 0;
    this.ordersPlaced = 0;
    this.ordersFailed = 0;
    this.cheapOrders = 0;
    this.hedgeOrders = 0;
    this.usdcDeployed = 0;
    this.potentialPayout = 0;
    this.orderSeq = 0;
    this.dailySpend = { date: "", usdc: 0 };
    this.bankrollWarned = false;
    this.positions.clear();
    this.settledWindows = [];
    this.pnlTimeline = [];
    Object.assign(this.pnl, {
      netPnl: 0,
      wins: 0,
      losses: 0,
      totalStaked: 0,
      totalReturned: 0,
      settledCount: 0,
      best: 0,
      worst: 0,
    });
    this.logger.info("config.updated", "Session reset — counters, history and PnL cleared");
  }

  // ----- config ------------------------------------------------------------

  getRuntime(): RuntimeConfig {
    return this.runtime;
  }

  updateConfig(patch: Partial<RuntimeConfig>): RuntimeConfig {
    const next = normalizeRuntimeConfig(this.runtime, patch);
    const wentLive = this.runtime.dryRun && !next.dryRun;
    this.runtime = next;
    this.bankrollWarned = false;
    this.logger.info("config.updated", "Configuration updated", {
      dryRun: next.dryRun,
      ...(wentLive ? { warning: "LIVE trading enabled" } : {}),
    });
    return next;
  }

  // ----- status ------------------------------------------------------------

  status(): EngineStatus {
    const open = this.openStats();
    return {
      state: this.state,
      dryRun: this.runtime.dryRun,
      startedAt: this.startedAt,
      lastScanAt: this.lastScanAt,
      activeMarkets: this.lastWatch.length,
      ordersPlaced: this.ordersPlaced,
      ordersFailed: this.ordersFailed,
      cheapOrders: this.cheapOrders,
      hedgeOrders: this.hedgeOrders,
      usdcDeployed: Math.round(this.usdcDeployed * 100) / 100,
      potentialPayout: Math.round(this.potentialPayout * 100) / 100,
      netPnlUsdc: Math.round(this.pnl.netPnl * 100) / 100,
      totalReturnedUsdc: Math.round(this.pnl.totalReturned * 100) / 100,
      openExposureUsdc: Math.round(open.staked * 100) / 100,
      openPotentialPayout: Math.round(open.payout * 100) / 100,
      // Revolving balance: bankroll grows/shrinks with realized PnL and frees up
      // as open positions settle. -1 signals "no cap" (bankroll 0).
      bankrollRemainingUsdc:
        this.runtime.bankrollUsdc > 0
          ? Math.round((this.runtime.bankrollUsdc + this.pnl.netPnl - open.staked) * 100) / 100
          : -1,
      spentTodayUsdc: this.spentToday(),
      trackedKeys: this.tradedKeys.size,
      serverTime: this.time.now(),
    };
  }

  watch(): MarketWatch[] {
    return this.lastWatch;
  }

  recentOrders(limit = 200): PlacedOrderRecord[] {
    return this.history.slice(-limit).reverse();
  }

  timeStatus() {
    return this.time.status();
  }

  positions_(): Promise<PositionsSummary> {
    return fetchPositions(this.config.dataApiHost, this.config.funderAddress);
  }

  pnlSnapshot(): PnlSnapshot {
    return {
      pnl: this.pnlView(),
      settledWindows: this.settledWindows,
      pnlTimeline: this.pnlTimeline,
    };
  }

  // ----- loop --------------------------------------------------------------

  private scheduleTick(delayMs: number): void {
    this.clearTimer();
    this.timer = setTimeout(() => {
      void this.runTick();
    }, delayMs);
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /** Capital tied up in open (unsettled) positions, plus naive max payout. */
  private openStats(): { staked: number; payout: number; legs: number; windows: number } {
    let staked = 0;
    let payout = 0;
    let legs = 0;
    let windows = 0;
    for (const g of this.positions.values()) {
      if (g.settled) continue;
      windows += 1;
      for (const l of g.legs.values()) {
        legs += 1;
        staked += l.cost;
        payout += l.shares;
      }
    }
    return { staked, payout, legs, windows };
  }

  /**
   * Revolving available balance: the bankroll grows/shrinks with realized PnL
   * and is only reduced by capital still tied up in OPEN positions. When a
   * window settles its stake is released (and returns/PnL fold into netPnl), so
   * the bot can keep betting instead of stalling once cumulative spend hits the
   * bankroll.
   */
  private remainingBankroll(): number {
    if (this.runtime.bankrollUsdc <= 0) return Number.POSITIVE_INFINITY;
    return this.runtime.bankrollUsdc + this.pnl.netPnl - this.openStats().staked;
  }

  /**
   * One scan cycle. Scheduling is recursive: the next tick is only queued once
   * this one finishes, so cycles can never overlap and pile up.
   */
  private async runTick(): Promise<void> {
    if (this.state !== "running" || this.ticking) return;
    this.ticking = true;
    try {
      if (this.time.isStale()) await this.time.sync();

      const events = await this.scanner.scan(this.runtime);
      this.lastScanAt = Date.now();
      this.pruneTradedKeys();

      const watch: MarketWatch[] = [];
      for (const event of events) {
        const books = await this.scanner.getTokenBooks(event);
        watch.push(this.toWatch(event, books));

        const tickSize = this.scanner.getTickSize(event.market);
        const opportunities = findOpportunities(this.runtime, event, books, tickSize);
        for (const opportunity of opportunities) {
          if (this.state !== "running") break;
          const key = this.tradeKey(
            event.slug,
            opportunity.token.outcome,
            `${opportunity.kind}-${opportunity.price}`,
          );
          if (this.tradedKeys.has(key)) continue;
          await this.placeOne(event, opportunity, key);
        }
      }

      this.lastWatch = watch;
      if (events.length === 0) {
        this.logger.debug("scan.idle", "No active markets in window");
      } else {
        this.logger.debug("market.watch", "Scanned active markets", { count: events.length });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error("scan.error", `Scan error: ${message}`);
    } finally {
      this.ticking = false;
      if (this.state === "running") {
        this.scheduleTick(this.runtime.pollIntervalMs);
      }
    }
  }

  private toWatch(event: UpDownEvent, books: TokenBook[]): MarketWatch {
    const reverse = pickReverseToken(books);
    const favorite = pickFavoriteToken(books, reverse);
    return {
      title: event.title,
      slug: event.slug,
      minutesLeft: Math.round(this.scanner.minutesLeft(event) * 10) / 10,
      windowStart: event.windowStart,
      windowEnd: event.windowEnd,
      books: books.map((b) => ({
        outcome: b.outcome,
        bestBid: b.bestBid,
        bestAsk: b.bestAsk,
        role:
          reverse && b.tokenId === reverse.tokenId
            ? "underdog"
            : favorite && b.tokenId === favorite.tokenId
              ? "favorite"
              : null,
      })),
    };
  }

  /** Place a single order, isolated so one failure never aborts the tick. */
  private async placeOne(
    event: UpDownEvent,
    opportunity: TradeOpportunity,
    key: string,
  ): Promise<void> {
    const dryRun = this.runtime.dryRun;
    const notional = opportunity.price * opportunity.size;

    // Bankroll cap (counts all deployed capital, paper or live).
    if (this.remainingBankroll() < notional) {
      if (!this.bankrollWarned) {
        this.logger.warn("order.capped", "Bankroll exhausted — pausing new orders", {
          bankroll: this.runtime.bankrollUsdc,
          deployed: Math.round(this.usdcDeployed * 100) / 100,
        });
        this.bankrollWarned = true;
      }
      return;
    }

    // Optional separate daily cap (live orders only).
    if (!dryRun && this.runtime.maxDailySpendUsdc > 0) {
      if (this.spentToday() + notional > this.runtime.maxDailySpendUsdc) {
        this.logger.warn("order.capped", "Daily spend cap reached — order skipped", {
          market: event.title,
          spentToday: this.spentToday(),
          cap: this.runtime.maxDailySpendUsdc,
        });
        return;
      }
    }

    const record: PlacedOrderRecord = {
      id: `o${++this.orderSeq}`,
      ts: Date.now(),
      kind: opportunity.kind,
      market: event.title,
      slug: event.slug,
      outcome: opportunity.token.outcome,
      tokenId: opportunity.token.tokenId,
      price: opportunity.price,
      size: opportunity.size,
      notionalUsdc: Math.round(notional * 100) / 100,
      dryRun,
      status: "placed",
    };

    this.logger.debug("order.placing", "Placing limit order", {
      kind: opportunity.kind,
      market: event.title,
      outcome: opportunity.token.outcome,
      price: opportunity.price,
      size: opportunity.size,
    });

    try {
      await this.trader.placeBuy(opportunity, dryRun);
      this.tradedKeys.set(key, event.windowEnd);
      this.ordersPlaced += 1;
      if (opportunity.kind === "cheap") this.cheapOrders += 1;
      else this.hedgeOrders += 1;
      this.usdcDeployed += notional;
      this.potentialPayout += opportunity.size;
      if (!dryRun) this.addSpend(notional);
      this.recordPosition(event, opportunity, notional);
      this.pushHistory(record);

      if (dryRun) {
        this.logger.debug("order.dry", "Dry-run order", record as never);
      } else {
        this.logger.info("order.live", "Live order placed", {
          kind: record.kind,
          market: record.market,
          outcome: record.outcome,
          price: record.price,
          size: record.size,
          notionalUsdc: record.notionalUsdc,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.ordersFailed += 1;
      this.pushHistory({ ...record, status: "failed", error: message });
      // Not marked traded — it will be retried on the next tick.
      this.logger.error("order.failed", `Order failed: ${message}`, {
        market: event.title,
        outcome: opportunity.token.outcome,
        price: opportunity.price,
      });
    }
  }

  // ----- PnL / settlement --------------------------------------------------

  private recordPosition(event: UpDownEvent, opp: TradeOpportunity, notional: number): void {
    let group = this.positions.get(event.slug);
    if (!group) {
      group = {
        slug: event.slug,
        title: event.title,
        asset: assetFromSlug(event.slug),
        windowEnd: event.windowEnd,
        outcomes: parseOutcomes(event),
        legs: new Map(),
        settled: false,
      };
      this.positions.set(event.slug, group);
    }
    let leg = group.legs.get(opp.token.outcomeIndex);
    if (!leg) {
      leg = { outcome: opp.token.outcome, outcomeIndex: opp.token.outcomeIndex, kind: opp.kind, shares: 0, cost: 0 };
      group.legs.set(opp.token.outcomeIndex, leg);
    }
    leg.shares += opp.size;
    leg.cost += notional;

    // Safety cap so the map can't grow unbounded if settlement stalls.
    while (this.positions.size > MAX_POSITIONS) {
      const oldest = this.positions.keys().next().value;
      if (oldest === undefined || oldest === event.slug) break;
      this.positions.delete(oldest);
    }
  }

  /** Resolve any held windows that have closed, turning them into realized PnL. */
  private async settleDuePositions(): Promise<void> {
    if (this.settling) return;
    const before = this.time.now() - SETTLE_GRACE_MS;
    const pending: Array<{ slug: string }> = [];
    for (const g of this.positions.values()) {
      if (!g.settled && g.windowEnd * 1000 < before) pending.push({ slug: g.slug });
    }
    if (pending.length === 0) return;

    this.settling = true;
    try {
      const resolutions = await fetchResolutions(this.config.gammaApiHost);
      for (const p of pending) {
        const winningIndex = resolutions.get(p.slug);
        if (winningIndex === undefined) continue; // not resolved yet — retry next poll
        this.settle(p.slug, winningIndex);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn("settle.failed", `Settlement check failed: ${message}`);
    } finally {
      this.settling = false;
    }
  }

  private settle(slug: string, winningIndex: number): void {
    const group = this.positions.get(slug);
    if (!group || group.settled) return;
    group.settled = true;

    const legs: SettledLeg[] = [...group.legs.values()].map((l) => {
      const won = l.outcomeIndex === winningIndex;
      const payout = won ? l.shares : 0; // $1 per winning share
      const pnl = payout - l.cost;
      if (won) this.pnl.wins += 1;
      else this.pnl.losses += 1;
      this.pnl.totalStaked += l.cost;
      this.pnl.totalReturned += payout;
      this.pnl.netPnl += pnl;
      return { outcome: l.outcome, kind: l.kind, shares: l.shares, cost: l.cost, won, payout, pnl };
    });

    const staked = legs.reduce((s, l) => s + l.cost, 0);
    const returned = legs.reduce((s, l) => s + l.payout, 0);
    const net = returned - staked;
    this.pnl.settledCount += 1;
    this.pnl.best = Math.max(this.pnl.best, net);
    this.pnl.worst = Math.min(this.pnl.worst, net);

    const settled: SettledWindow = {
      at: Date.now(),
      slug: group.slug,
      title: group.title,
      asset: group.asset,
      winningOutcome: group.outcomes[winningIndex] ?? `#${winningIndex}`,
      legs,
      staked,
      returned,
      net,
    };
    this.settledWindows.unshift(settled);
    if (this.settledWindows.length > MAX_SETTLED) this.settledWindows.length = MAX_SETTLED;

    this.positions.delete(slug);

    // Settling frees this window's stake (plus any return) back into the
    // available balance, so re-arm the cap warning and let the loop resume.
    this.bankrollWarned = false;

    this.pnlTimeline.push({ t: Date.now(), net: Math.round(this.pnl.netPnl * 100) / 100 });
    if (this.pnlTimeline.length > MAX_TIMELINE) this.pnlTimeline.shift();

    this.logger.info("settle.done", `Settled ${settled.asset} window`, {
      market: settled.title,
      won: settled.winningOutcome,
      staked: Math.round(staked * 100) / 100,
      returned: Math.round(returned * 100) / 100,
      net: Math.round(net * 100) / 100,
    });
  }

  private pnlView(): PnlView {
    const open = this.openStats();
    const openStaked = open.staked;
    const openLegs = open.legs;
    const openWindows = open.windows;
    const decided = this.pnl.wins + this.pnl.losses;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return {
      netPnl: r2(this.pnl.netPnl),
      realizedReturnPct: this.pnl.totalStaked > 0 ? (this.pnl.netPnl / this.pnl.totalStaked) * 100 : 0,
      wins: this.pnl.wins,
      losses: this.pnl.losses,
      winRate: decided > 0 ? this.pnl.wins / decided : 0,
      totalStaked: r2(this.pnl.totalStaked),
      totalReturned: r2(this.pnl.totalReturned),
      settledWindowsCount: this.pnl.settledCount,
      openStaked: r2(openStaked),
      openLegs,
      openWindows,
      best: r2(this.pnl.best),
      worst: r2(this.pnl.worst),
    };
  }

  // ----- helpers -----------------------------------------------------------

  private tradeKey(slug: string, outcome: string, kind: string): string {
    return `${slug}:${outcome}:${kind}`;
  }

  private pruneTradedKeys(): void {
    const cutoff = this.time.nowSeconds() - KEY_RETENTION_SECONDS;
    for (const [key, windowEnd] of this.tradedKeys) {
      if (windowEnd < cutoff) this.tradedKeys.delete(key);
    }
  }

  private pushHistory(record: PlacedOrderRecord): void {
    this.history.push(record);
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  private spentToday(): number {
    const today = utcDateKey(this.time.now());
    if (this.dailySpend.date !== today) return 0;
    return Math.round(this.dailySpend.usdc * 100) / 100;
  }

  private addSpend(notional: number): void {
    const today = utcDateKey(this.time.now());
    if (this.dailySpend.date !== today) {
      this.dailySpend = { date: today, usdc: 0 };
    }
    this.dailySpend.usdc += notional;
  }
}
