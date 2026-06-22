/**
 * Positions & PnL.
 *
 * Pulled from Polymarket's public Data API by the proxy (funder) address:
 *   GET {DATA_API_HOST}/positions?user=<address>
 *
 * Field names in that API have shifted over time, so each value is read
 * defensively with several fallbacks. If the address is unknown (paper mode
 * without a funder) or the API is unreachable, `available` is false and the UI
 * shows an explanatory note rather than fabricated numbers.
 */

import type { Position, PositionsSummary } from "./types.js";

function num(...candidates: unknown[]): number {
  for (const c of candidates) {
    const n = typeof c === "string" ? Number(c) : (c as number);
    if (typeof n === "number" && !Number.isNaN(n)) return n;
  }
  return 0;
}

function str(...candidates: unknown[]): string {
  for (const c of candidates) {
    if (typeof c === "string" && c.length > 0) return c;
  }
  return "";
}

export async function fetchPositions(
  dataApiHost: string,
  address: string | undefined,
): Promise<PositionsSummary> {
  const base: PositionsSummary = {
    fetchedAt: Date.now(),
    address: address ?? null,
    positions: [],
    totalValue: 0,
    totalPnl: 0,
    available: false,
  };

  if (!address) {
    return { ...base, note: "Set FUNDER_ADDRESS to see live positions and PnL." };
  }

  let raw: unknown;
  try {
    const url = new URL("/positions", dataApiHost);
    url.searchParams.set("user", address);
    url.searchParams.set("sizeThreshold", "0.1");
    const response = await fetch(url);
    if (!response.ok) {
      return { ...base, note: `Data API returned ${response.status}.` };
    }
    raw = await response.json();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ...base, note: `Could not reach Data API: ${message}` };
  }

  const rows = Array.isArray(raw) ? raw : [];
  const positions: Position[] = rows.map((row) => {
    const r = row as Record<string, unknown>;
    const size = num(r.size, r.shares);
    const avgPrice = num(r.avgPrice, r.averagePrice, r.avg_price);
    const curPrice = num(r.curPrice, r.currentPrice, r.cur_price, r.price);
    const value = num(r.currentValue, r.value, r.current_value) || size * curPrice;
    const pnl = num(r.cashPnl, r.cash_pnl, r.pnl) || (curPrice - avgPrice) * size;
    return {
      tokenId: str(r.asset, r.tokenId, r.token_id, r.conditionId),
      outcome: str(r.outcome),
      title: str(r.title, r.market, r.eventTitle),
      size,
      avgPrice,
      curPrice,
      value,
      pnl,
    };
  });

  const totalValue = positions.reduce((sum, p) => sum + p.value, 0);
  const totalPnl = positions.reduce((sum, p) => sum + p.pnl, 0);

  return {
    ...base,
    positions,
    totalValue,
    totalPnl,
    available: true,
  };
}
