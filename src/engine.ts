import { normalizeRuntimeConfig } from "./config.js";
import type { BotConfig } from "./config.js";
import { Logger } from "./logger.js";
import { MarketScanner } from "./market-scanner.js";
import { fetchPositions } from "./positions.js";
import { findOpportunities } from "./strategy.js";
import { TimeSync } from "./time-sync.js";
import { Trader } from "./trader.js";
import type {
  EngineState,
  EngineStatus,
  MarketWatch,
  PlacedOrderRecord,
  PositionsSummary,
  RuntimeConfig,
  TradeOpportunity,
  UpDownEvent,
} from "./types.js";

const HISTORY_LIMIT = 1000;
// Keep a placed-key for one window past its close so we don't re-post into a
// window that is technically still being returned by the API, then drop it.
const KEY_RETENTION_SECONDS = 30 * 60;

function utcDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export class Engine {
  private state: EngineState = "idle";
  private runtime: RuntimeConfig;
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;

  /** placed price-level key -> the window end (seconds) it belongs to. */
  private readonly tradedKeys = new Map<string, number>();
  private readonly history: PlacedOrderRecord[] = [];
  private lastWatch: MarketWatch[] = [];

  private startedAt: number | null = null;
  private lastScanAt: number | null = null;
  private ordersPlaced = 0;
  private ordersFailed = 0;
  private orderSeq = 0;
  private dailySpend = { date: "", usdc: 0 };

  constructor(
    private readonly config: BotConfig,
    runtime: RuntimeConfig,
    private readonly logger: Logger,
    private readonly time: TimeSync,
    private readonly scanner: MarketScanner,
    private readonly trader: Trader,
  ) {
    this.runtime = runtime;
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
    this.logger.info("engine.started", "Reverse bot started", {
      dryRun: this.runtime.dryRun,
      markets: this.runtime.marketSlugPrefixes,
      pollMs: this.runtime.pollIntervalMs,
    });
    this.scheduleTick(0);
  }

  stop(): void {
    if (this.state !== "running") return;
    this.state = "stopped";
    this.clearTimer();
    this.logger.info("engine.stopped", "Reverse bot stopped");
  }

  /** Emergency stop — halt all order posting immediately. */
  kill(): void {
    this.state = "killed";
    this.clearTimer();
    this.logger.error("engine.killed", "KILL SWITCH — all order posting halted");
  }

  // ----- config ------------------------------------------------------------

  getRuntime(): RuntimeConfig {
    return this.runtime;
  }

  updateConfig(patch: Partial<RuntimeConfig>): RuntimeConfig {
    const next = normalizeRuntimeConfig(this.runtime, patch);
    const wentLive = this.runtime.dryRun && !next.dryRun;
    this.runtime = next;
    this.logger.info("config.updated", "Configuration updated", {
      dryRun: next.dryRun,
      ...(wentLive ? { warning: "LIVE trading enabled" } : {}),
    });
    return next;
  }

  // ----- status ------------------------------------------------------------

  status(): EngineStatus {
    return {
      state: this.state,
      dryRun: this.runtime.dryRun,
      startedAt: this.startedAt,
      lastScanAt: this.lastScanAt,
      activeMarkets: this.lastWatch.length,
      ordersPlaced: this.ordersPlaced,
      ordersFailed: this.ordersFailed,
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

  positions(): Promise<PositionsSummary> {
    return fetchPositions(this.config.dataApiHost, this.config.funderAddress);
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
        watch.push({
          title: event.title,
          slug: event.slug,
          minutesLeft: Math.round(this.scanner.minutesLeft(event) * 10) / 10,
          books: books.map((b) => ({
            outcome: b.outcome,
            bestBid: b.bestBid,
            bestAsk: b.bestAsk,
          })),
        });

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
        this.logger.debug("market.watch", "Scanned active markets", {
          count: events.length,
        });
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

  /** Place a single order, isolated so one failure never aborts the tick. */
  private async placeOne(
    event: UpDownEvent,
    opportunity: TradeOpportunity,
    key: string,
  ): Promise<void> {
    const dryRun = this.runtime.dryRun;
    const notional = opportunity.price * opportunity.size;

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
      if (!dryRun) this.addSpend(notional);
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
