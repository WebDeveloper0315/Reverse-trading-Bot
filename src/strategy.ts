import type { RuntimeConfig, TradeOpportunity, TokenBook, UpDownEvent } from "./types.js";

function computeSize(usdcBudget: number, price: number, maxShares: number): number {
  const shares = usdcBudget / Math.max(price, 0.01);
  const capped = Math.min(shares, maxShares);
  return Math.max(1, Math.floor(capped * 100) / 100);
}

/** USDC budget for a single order: a fixed amount, or a % of the bankroll. */
function orderBudget(config: RuntimeConfig, kind: "cheap" | "expensive"): number {
  if (config.orderSizeMode === "percent") {
    const pct = kind === "cheap" ? config.cheapOrderPct : config.expensiveOrderPct;
    return config.bankrollUsdc * (Math.max(0, pct) / 100);
  }
  return kind === "cheap" ? config.cheapOrderUsdc : config.expensiveOrderUsdc;
}

function cheapLimitPrices(config: RuntimeConfig): number[] {
  const prices: number[] = [];
  for (let p = config.cheapBuyMin; p <= config.cheapBuyMax + 0.0001; p += 0.01) {
    prices.push(Math.round(p * 100) / 100);
  }
  return prices;
}

function expensiveLimitPrices(config: RuntimeConfig): number[] {
  const prices: number[] = [];
  for (let p = config.expensiveBuyMin; p <= config.expensiveBuyMax + 0.0001; p += 0.01) {
    prices.push(Math.round(p * 100) / 100);
  }
  return prices;
}

export function pickReverseToken(books: TokenBook[]): TokenBook | null {
  const withAsk = books.filter((book) => book.bestAsk !== null);
  if (withAsk.length === 0) return null;

  // Reverse side = the cheaper outcome (underdog / reversal bet)
  return withAsk.reduce((cheapest, book) =>
    (book.bestAsk ?? 1) < (cheapest.bestAsk ?? 1) ? book : cheapest,
  );
}

export function pickFavoriteToken(books: TokenBook[], reverse: TokenBook | null): TokenBook | null {
  if (!reverse) return null;
  return books.find((book) => book.tokenId !== reverse.tokenId && book.bestAsk !== null) ?? null;
}

function buildOpportunity(
  kind: "cheap" | "expensive",
  event: UpDownEvent,
  token: TokenBook,
  price: number,
  usdcBudget: number,
  maxShares: number,
  tickSize: string,
): TradeOpportunity {
  return {
    kind,
    event,
    token,
    price,
    size: computeSize(usdcBudget, price, maxShares),
    tickSize,
    negRisk: event.market.negRisk,
  };
}

/**
 * Build the full set of candidate orders for an event. Deduplication against
 * already-placed price levels is the engine's responsibility — this function is
 * pure with respect to the order book.
 */
export function findOpportunities(
  config: RuntimeConfig,
  event: UpDownEvent,
  books: TokenBook[],
  tickSize: string,
): TradeOpportunity[] {
  const opportunities: TradeOpportunity[] = [];

  const reverseToken = pickReverseToken(books);
  if (!reverseToken) return opportunities;

  // Cheap reversal leg on the underdog. These bids sit below market and only
  // fill if the price drops to us, so they carry no "buy at a coin-flip" risk.
  for (const price of cheapLimitPrices(config)) {
    opportunities.push(
      buildOpportunity(
        "cheap",
        event,
        reverseToken,
        price,
        orderBudget(config, "cheap"),
        config.maxSharesPerOrder,
        tickSize,
      ),
    );
  }

  if (!config.enableExpensiveHedge) return opportunities;

  const favoriteToken = pickFavoriteToken(books, reverseToken);
  if (!favoriteToken) return opportunities;

  // Hedge guard: a BUY limit at 0.95 fills immediately at the ask, so if the
  // "favorite" is only marginally ahead (e.g. ask 0.50 in a balanced window) we
  // would buy a coin-flip position with no edge. Only post the hedge once the
  // favorite is genuinely a favorite — its ask at/above hedgeMinFavoriteAsk.
  if ((favoriteToken.bestAsk ?? 0) < config.hedgeMinFavoriteAsk) {
    return opportunities;
  }

  for (const price of expensiveLimitPrices(config)) {
    opportunities.push(
      buildOpportunity(
        "expensive",
        event,
        favoriteToken,
        price,
        orderBudget(config, "expensive"),
        config.maxSharesPerOrder,
        tickSize,
      ),
    );
  }

  return opportunities;
}
