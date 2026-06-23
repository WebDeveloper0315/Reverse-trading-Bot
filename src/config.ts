import "dotenv/config";

import type { RuntimeConfig } from "./types.js";

function envString(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (value === undefined || value === "") {
    throw new Error(`Missing required env var: ${key}`);
  }
  return value;
}

function envNumber(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number(raw);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid number for env var ${key}: ${raw}`);
  }
  return parsed;
}

function envBoolean(key: string, fallback: boolean): boolean {
  const raw = process.env[key];
  if (raw === undefined || raw === "") return fallback;
  return raw.toLowerCase() === "true" || raw === "1";
}

function envList(key: string, fallback: string[]): string[] {
  const raw = process.env[key];
  if (raw === undefined || raw === "") return fallback;
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export interface BotConfig {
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
  maxDailySpendUsdc: number;
  dryRun: boolean;
  serverPort: number;
  dataApiHost: string;
  privateKey?: `0x${string}`;
  funderAddress?: `0x${string}`;
  signatureType: number;
  clobHost: string;
  chainId: number;
  clobApiKey?: string;
  clobSecret?: string;
  clobPassphrase?: string;
  gammaApiHost: string;
}

export function loadConfig(): BotConfig {
  const dryRun = envBoolean("DRY_RUN", true);

  return {
    pollIntervalMs: envNumber("POLL_INTERVAL_MS", 5000),
    marketSlugPrefixes: envList("MARKET_SLUG_PREFIXES", [
      "btc-updown-15m",
      "eth-updown-15m",
    ]),
    cheapBuyMin: envNumber("CHEAP_BUY_MIN", 0.07),
    cheapBuyMax: envNumber("CHEAP_BUY_MAX", 0.1),
    expensiveBuyMin: envNumber("EXPENSIVE_BUY_MIN", 0.9),
    expensiveBuyMax: envNumber("EXPENSIVE_BUY_MAX", 0.95),
    enableExpensiveHedge: envBoolean("ENABLE_EXPENSIVE_HEDGE", true),
    hedgeMinFavoriteAsk: envNumber("HEDGE_MIN_FAVORITE_ASK", 0.85),
    cheapOrderUsdc: envNumber("CHEAP_ORDER_USDC", 10),
    expensiveOrderUsdc: envNumber("EXPENSIVE_ORDER_USDC", 50),
    orderSizeMode:
      envString("ORDER_SIZE_MODE", "fixed").toLowerCase() === "percent" ? "percent" : "fixed",
    cheapOrderPct: envNumber("CHEAP_ORDER_PCT", 1),
    expensiveOrderPct: envNumber("EXPENSIVE_ORDER_PCT", 5),
    maxSharesPerOrder: envNumber("MAX_SHARES_PER_ORDER", 90),
    bankrollUsdc: envNumber("BANKROLL_USDC", 1000),
    currency: envString("CURRENCY", "USDC").trim().toUpperCase().slice(0, 8),
    minutesBeforeCloseMin: envNumber("MINUTES_BEFORE_CLOSE_MIN", 0),
    minutesBeforeCloseMax: envNumber("MINUTES_BEFORE_CLOSE_MAX", 15),
    maxDailySpendUsdc: envNumber("MAX_DAILY_SPEND_USDC", 0),
    dryRun,
    serverPort: envNumber("SERVER_PORT", 4317),
    dataApiHost: envString("DATA_API_HOST", "https://data-api.polymarket.com"),
    privateKey: process.env.PRIVATE_KEY as `0x${string}` | undefined,
    funderAddress: process.env.FUNDER_ADDRESS as `0x${string}` | undefined,
    signatureType: envNumber("SIGNATURE_TYPE", 2),
    clobHost: envString("CLOB_HOST", "https://clob.polymarket.com"),
    chainId: envNumber("CHAIN_ID", 137),
    clobApiKey: process.env.CLOB_API_KEY,
    clobSecret: process.env.CLOB_SECRET,
    clobPassphrase: process.env.CLOB_PASSPHRASE,
    gammaApiHost: envString("GAMMA_API_HOST", "https://gamma-api.polymarket.com"),
  };
}

/** Extract the strategy/timing subset that the UI is allowed to mutate. */
export function toRuntimeConfig(config: BotConfig): RuntimeConfig {
  return {
    pollIntervalMs: config.pollIntervalMs,
    marketSlugPrefixes: config.marketSlugPrefixes,
    cheapBuyMin: config.cheapBuyMin,
    cheapBuyMax: config.cheapBuyMax,
    expensiveBuyMin: config.expensiveBuyMin,
    expensiveBuyMax: config.expensiveBuyMax,
    enableExpensiveHedge: config.enableExpensiveHedge,
    hedgeMinFavoriteAsk: config.hedgeMinFavoriteAsk,
    cheapOrderUsdc: config.cheapOrderUsdc,
    expensiveOrderUsdc: config.expensiveOrderUsdc,
    orderSizeMode: config.orderSizeMode,
    cheapOrderPct: config.cheapOrderPct,
    expensiveOrderPct: config.expensiveOrderPct,
    maxSharesPerOrder: config.maxSharesPerOrder,
    bankrollUsdc: config.bankrollUsdc,
    currency: config.currency,
    minutesBeforeCloseMin: config.minutesBeforeCloseMin,
    minutesBeforeCloseMax: config.minutesBeforeCloseMax,
    dryRun: config.dryRun,
    maxDailySpendUsdc: config.maxDailySpendUsdc,
  };
}

/**
 * Validate and clamp a runtime-config patch coming from the UI. Returns a fully
 * normalized RuntimeConfig; throws on values that make no sense.
 */
export function normalizeRuntimeConfig(
  base: RuntimeConfig,
  patch: Partial<RuntimeConfig>,
): RuntimeConfig {
  const next: RuntimeConfig = { ...base, ...patch };

  const inUnit = (label: string, v: number) => {
    if (Number.isNaN(v) || v <= 0 || v >= 1) {
      throw new Error(`${label} must be between 0 and 1 (exclusive)`);
    }
  };
  inUnit("cheapBuyMin", next.cheapBuyMin);
  inUnit("cheapBuyMax", next.cheapBuyMax);
  inUnit("expensiveBuyMin", next.expensiveBuyMin);
  inUnit("expensiveBuyMax", next.expensiveBuyMax);
  inUnit("hedgeMinFavoriteAsk", next.hedgeMinFavoriteAsk);

  if (next.cheapBuyMin > next.cheapBuyMax) {
    throw new Error("cheapBuyMin cannot exceed cheapBuyMax");
  }
  if (next.expensiveBuyMin > next.expensiveBuyMax) {
    throw new Error("expensiveBuyMin cannot exceed expensiveBuyMax");
  }
  if (next.pollIntervalMs < 1000) {
    throw new Error("pollIntervalMs must be at least 1000ms");
  }
  if (next.cheapOrderUsdc <= 0 || next.expensiveOrderUsdc <= 0) {
    throw new Error("order USDC amounts must be positive");
  }
  if (next.maxSharesPerOrder <= 0) {
    throw new Error("maxSharesPerOrder must be positive");
  }
  if (next.maxDailySpendUsdc < 0) {
    throw new Error("maxDailySpendUsdc cannot be negative");
  }
  if (next.bankrollUsdc < 0) {
    throw new Error("bankrollUsdc cannot be negative");
  }
  next.cheapOrderPct = Math.max(0, Math.min(100, next.cheapOrderPct));
  next.expensiveOrderPct = Math.max(0, Math.min(100, next.expensiveOrderPct));
  next.orderSizeMode = next.orderSizeMode === "percent" ? "percent" : "fixed";
  next.currency = String(next.currency || "USDC").trim().toUpperCase().slice(0, 8) || "USDC";
  if (!Array.isArray(next.marketSlugPrefixes) || next.marketSlugPrefixes.length === 0) {
    throw new Error("marketSlugPrefixes must list at least one prefix");
  }

  return next;
}

export function validateTradingConfig(config: BotConfig): void {
  if (config.dryRun) return;

  if (!config.privateKey) {
    throw new Error("PRIVATE_KEY is required when DRY_RUN=false");
  }
  if (!config.funderAddress) {
    throw new Error("FUNDER_ADDRESS is required when DRY_RUN=false");
  }
}
