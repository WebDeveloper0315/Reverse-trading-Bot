/**
 * Window resolutions.
 *
 * A 15-minute market resolves with one outcome priced ~1 and the rest ~0. We
 * read recently-closed events from the Gamma API and map each slug to its
 * winning outcome index, which the engine uses to settle held positions into
 * realized PnL (winner pays $1/share, losers pay $0).
 */

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function parsePrices(raw: unknown): number[] {
  const arr = typeof raw === "string" ? safeJson(raw) : raw;
  return Array.isArray(arr) ? arr.map((p) => Number(p)) : [];
}

export async function fetchResolutions(gammaHost: string): Promise<Map<string, number>> {
  const url = new URL("/events", gammaHost);
  url.searchParams.set("tag_slug", "15M");
  url.searchParams.set("closed", "true");
  url.searchParams.set("limit", "100");
  url.searchParams.set("order", "endDate");
  url.searchParams.set("ascending", "false");

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Gamma closed-events API error: ${response.status}`);

  const events = (await response.json()) as Array<{
    slug: string;
    markets?: Array<{ outcomePrices?: unknown }>;
  }>;

  const out = new Map<string, number>();
  for (const event of events) {
    const market = event.markets?.[0];
    if (!market) continue;
    const prices = parsePrices(market.outcomePrices);
    if (prices.length === 0) continue;
    const winningIndex = prices.findIndex((p) => p >= 0.99);
    if (winningIndex >= 0) out.set(event.slug, winningIndex);
  }
  return out;
}
