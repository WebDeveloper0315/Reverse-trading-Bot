export const cents = (v: number | null): string =>
  v === null || v === undefined ? "—" : `${Math.round(v * 100)}¢`;

export const usd = (v: number): string =>
  `${v < 0 ? "-" : ""}$${Math.abs(v).toFixed(2)}`;

export const time = (ts: number | null): string =>
  ts ? new Date(ts).toLocaleTimeString() : "—";

export const clock = (ts: number): string =>
  new Date(ts).toLocaleTimeString([], { hour12: false });

export function ago(ts: number | null): string {
  if (!ts) return "—";
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}
