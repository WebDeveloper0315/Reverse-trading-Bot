export const cents = (v: number | null): string =>
  v === null || v === undefined ? "—" : `${Math.round(v * 100)}¢`;

export const usd = (v: number): string =>
  `${v < 0 ? "-" : ""}$${Math.abs(v).toFixed(2)}`;

/** Bare number with thousands separators — 0 dp at scale, 2 dp for small. */
export const money = (n: number): string =>
  Number(n).toLocaleString("en-US", {
    minimumFractionDigits: Math.abs(n) >= 100 ? 0 : 2,
    maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2,
  });

/** Signed amount with a currency unit, e.g. "+224 USDC". */
export const signed = (n: number, cur: string): string =>
  `${n >= 0 ? "+" : "-"}${money(Math.abs(n))} ${cur}`;

export const signClass = (n: number): "pos" | "neg" | "flat" =>
  n > 0.0001 ? "pos" : n < -0.0001 ? "neg" : "flat";

export const pad = (n: number): string => (n < 10 ? "0" : "") + n;

export const clock = (ts: number): string => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

export function dur(ms: number): string {
  if (ms < 0) ms = 0;
  let s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  s = s % 60;
  return (h > 0 ? `${h}h ` : "") + `${pad(m)}m ${pad(s)}s`;
}

export function ago(ts: number | null): string {
  if (!ts) return "—";
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}
