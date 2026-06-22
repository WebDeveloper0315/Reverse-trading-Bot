# Polymarket Reverse trading Bot

TypeScript automation for my Polymarket reverse strategy on **15-minute BTC/ETH Up or Down** markets.

---

## My Polymarket account
<img width="836" height="325" alt="image" src="https://github.com/user-attachments/assets/ebad3add-0f35-4e8e-a386-53d4b5f7bb9a" />

| | |
|---|---|
| **Profile** | [@odahoa](https://polymarket.com/@odahoa?tab=activity) |
| **Username** | `odahoa` |
| **Proxy wallet** | `0xe2511c9e41c5e762887e538b1d6e7221807aa237` |
| **Markets** | `btc-updown-15m`, `eth-updown-15m` |

All activity, positions, and PnL live on my profile:  
**https://polymarket.com/@odahoa?tab=activity**

This bot trades **from that account** — it automates what I already do manually. It is not copy trading and does not watch any other wallet.

---

## Overview

Polymarket runs 15-minute windows like:

> **Bitcoin Up or Down — 1:45PM–2:00PM ET**

Each window has two tokens:

| Token | Wins when |
|-------|-----------|
| **Up** | Price at end ≥ price at start |
| **Down** | Price at end < price at start |

Winning tokens pay **$1.00**. Losing tokens pay **$0.00**.

My strategy — the **reverse bot** — posts limit **BUY** orders on **both sides** every window:

1. **Cheap reversal side (7–10¢)** on the underdog outcome  
2. **Expensive hedge side (90–95¢)** on the favorite outcome  

That is the same pattern visible on my [activity tab](https://polymarket.com/@odahoa?tab=activity): round limit prices (7¢, 8¢, 10¢ … 95¢), 20–90 shares per fill, no sells — hold to resolution.

---

## Why "reverse"?

Early in a window, price often trends one way:

```
BTC pumps in first 10 minutes
  → Up token   ~90–97¢  (favorite)
  → Down token ~3–10¢   (underdog)
```

The crowd prices the underdog as nearly dead. The **reverse bet** is: *it flips before the window closes*.

| Leg | Outcome | Entry | If it wins |
|-----|---------|-------|------------|
| **Reverse** | Underdog | 7–10¢ | ~10–14× |
| **Hedge** | Favorite | 90–95¢ | ~5–11% |

Only one side pays $1 per window. I run both legs because:

- Cheap fills are rare but pay huge when they hit.
- Hedge fills are smaller profit but hit more often.
- Over hundreds of windows, a few reversals cover many losses.

---

## How I trade (manual → bot)

From my account history:

| Pattern | Detail |
|---------|--------|
| Markets | BTC & ETH 15m Up/Down only |
| Order type | Limit BUY only — never sell |
| Cheap leg | Fills at 7–10¢ (sometimes 5–25¢) on underdog |
| Hedge leg | Fills at 90–95¢ on favorite |
| Both sides | Same window — e.g. Down @ 95¢ and Up @ 15¢ |
| Size | 20–90 shares per order |

The bot replaces hand-placing every limit order each window.

---

## Bot logic

Every **5 seconds** (configurable):

```
1. Scan active btc-updown-15m / eth-updown-15m markets
2. Load Up & Down order books (CLOB API)
3. Underdog  = outcome with lower best ask
4. Favorite  = the other outcome
5. Post limit BUYs on underdog  @ 7¢, 8¢, 9¢, 10¢
6. Post limit BUYs on favorite  @ 90¢–95¢  (if hedge enabled)
7. Skip price levels already posted this session
```

### Cheap leg — underdog @ 7–10¢

```
Down best ask = 4¢  →  bot bids 7¢, 8¢, 9¢, 10¢ on Down
```

If Down reverses and wins:

```
90 shares × 8¢  =  $7.20 in
90 shares × $1  =  $90.00 out   →  +$82.80 (~1,150%)
```

### Hedge leg — favorite @ 90–95¢

```
Up best ask = 97¢  →  bot bids 90¢–95¢ on Up
```

If Up holds and wins:

```
52 shares × 95¢  =  $49.40 in
52 shares × $1   =  $52.00 out  →  +$2.60 (~5%)
```

---

## Example window

**Market:** Bitcoin Up or Down — 1:45–2:00 PM ET  
**BTC pumped early** → Up favored, Down cheap

| Token | Book | Bot posts |
|-------|------|-----------|
| Up (favorite) | ask 97¢ | BUY limits @ 90–95¢ |
| Down (underdog) | ask 4¢ | BUY limits @ 7–10¢ |

| Result | Cheap leg | Hedge leg |
|--------|-----------|-----------|
| Up wins | Down → $0 | Up → small profit |
| Down reverses | Down → big profit | Up → $0 |

---

## Return table

| Buy price | Payout | Return if win |
|-----------|--------|---------------|
| 7¢ | $1.00 | +1,329% |
| 8¢ | $1.00 | +1,150% |
| 9¢ | $1.00 | +1,011% |
| 10¢ | $1.00 | +900% |
| 95¢ | $1.00 | +5% |

Most 7–10¢ bets go to zero. Edge comes from occasional reversals at high multiples.

---

## Control dashboard

The bot runs as a single Node process that also serves a **local web dashboard**
(bound to `127.0.0.1` only — never exposed to the network, because the process
holds a signing key). From the dashboard you can:

- **Start / Stop / Kill switch** — arm the bot, pause it, or emergency-halt all
  order posting. The bot does **not** auto-trade on boot; you arm it from the UI.
- **Edit config live** — price ranges, USDC sizes, hedge on/off, poll interval,
  window timing, daily spend cap, and the **Paper ⇄ Live** toggle — no restart.
- **Positions & PnL** — pulled from the Polymarket Data API by your proxy wallet.
- **Status feed + order history** — live event stream (important-only by default)
  and a searchable list of every placed/failed order.
- **Clock sync indicator** — shows the measured offset between this machine and
  Polymarket's clock (see *Time sync* below).

The console stays quiet on purpose: it prints only important status
(`started` / `stopped` / `live order` / `error` / `kill`). Everything else streams
to the dashboard over WebSocket.

```bash
npm run ui:build   # one-time: install + build the dashboard
npm start          # starts engine + dashboard at http://127.0.0.1:4317
```

For live UI development with hot reload, run the backend and the Vite dev server
in two terminals:

```bash
npm start          # backend on :4317
npm run ui:dev     # dashboard on :5173 (proxies API/WS to :4317)
```

---

## What changed from the original bot

The trading logic is the same reverse strategy; these correctness/robustness
fixes were added alongside the UI:

| Fix | What it does |
|-----|--------------|
| **Time sync** | Window timing no longer trusts the local clock. The bot measures an offset against Polymarket's HTTP `Date` header and uses corrected time for all window math. |
| **Hedge guard** | The 90–95¢ hedge leg is only posted when the favorite's best ask is ≥ `HEDGE_MIN_FAVORITE_ASK` (default 0.85), so a balanced/early window can't fill a "hedge" at a coin-flip ~50¢. |
| **No overlapping scans** | The poll loop is recursive (`setTimeout` after each tick) instead of `setInterval`, so slow ticks can't stack up. |
| **Per-order isolation** | A single rejected order no longer aborts the rest of the tick; it's logged and retried next cycle. |
| **Bounded memory** | Placed-key tracking is pruned once windows close, so it can't grow unbounded over long runs. |
| **Daily spend cap** | `MAX_DAILY_SPEND_USDC` (0 = off) caps live USDC committed per UTC day. |

---

## Requirements

- **Node.js 20.10+** (required by Fastify 5 and the official Polymarket SDK). A
  `.nvmrc` is included — run `nvm use`.

## Quick start

```bash
cd reverse-bot
nvm use            # Node 20.10+
npm install
npm run ui:build
cp .env.example .env
npm start          # dry-run dashboard at http://127.0.0.1:4317
```

### Go live on @odahoa

```env
DRY_RUN=false
PRIVATE_KEY=0x...                                           # account signing key
FUNDER_ADDRESS=0xe2511c9e41c5e762887e538b1d6e7221807aa237   # @odahoa proxy wallet
SIGNATURE_TYPE=2
```

| `SIGNATURE_TYPE` | Use for |
|------------------|---------|
| `0` | EOA / MetaMask |
| `2` | Gnosis Safe proxy *(typical Polymarket account)* |
| `3` | POLY_1271 deposit wallet |

---

## Config

### Strategy

| Variable | Default | Description |
|----------|---------|-------------|
| `CHEAP_BUY_MIN` | `0.07` | Low end of reversal bids |
| `CHEAP_BUY_MAX` | `0.10` | High end of reversal bids |
| `CHEAP_ORDER_USDC` | `10` | USDC per cheap limit order |
| `ENABLE_EXPENSIVE_HEDGE` | `true` | Post 90–95¢ favorite bids |
| `EXPENSIVE_BUY_MIN` | `0.90` | Low end of hedge bids |
| `EXPENSIVE_BUY_MAX` | `0.95` | High end of hedge bids |
| `EXPENSIVE_ORDER_USDC` | `50` | USDC per hedge limit order |
| `HEDGE_MIN_FAVORITE_ASK` | `0.85` | Skip the hedge unless the favorite's ask is ≥ this |
| `MAX_SHARES_PER_ORDER` | `90` | Max shares per order |

### Markets & timing

| Variable | Default | Description |
|----------|---------|-------------|
| `MARKET_SLUG_PREFIXES` | `btc-updown-15m,eth-updown-15m` | Markets to scan |
| `POLL_INTERVAL_MS` | `5000` | Scan interval |
| `MINUTES_BEFORE_CLOSE_MIN` | `0` | Start trading N min into window |
| `MINUTES_BEFORE_CLOSE_MAX` | `15` | Stop trading N min before close |

Trade only late window (when cheap tokens show up):

```env
MINUTES_BEFORE_CLOSE_MIN=3
MINUTES_BEFORE_CLOSE_MAX=12
```

### Safety

| Variable | Default | Description |
|----------|---------|-------------|
| `DRY_RUN` | `true` | Log only — no real orders (toggleable live from the UI) |
| `MAX_DAILY_SPEND_USDC` | `0` | Cap on live USDC committed per UTC day (0 = no cap) |
| `SERVER_PORT` | `4317` | Local dashboard port (bound to 127.0.0.1) |

---

## Project layout

```
reverse-bot/
├── src/
│   ├── index.ts           # wires engine + dashboard, important-only console
│   ├── engine.ts          # scan loop, lifecycle, dedup, spend cap, history
│   ├── server.ts          # Fastify REST + WebSocket, serves the dashboard
│   ├── market-scanner.ts  # active 15m markets + books (corrected time)
│   ├── strategy.ts        # underdog/favorite + limit prices + hedge guard
│   ├── trader.ts          # CLOB order submission (lazy live client)
│   ├── positions.ts       # positions & PnL from the Data API
│   ├── time-sync.ts       # clock offset vs Polymarket
│   ├── logger.ts          # level-gated console + event bus
│   ├── types.ts
│   └── config.ts
├── ui/                    # Vite + React control dashboard
│   └── src/
│       ├── App.tsx
│       ├── api.ts         # REST + WebSocket client
│       └── components/    # header, controls, config, watch, positions, logs
├── .env.example
└── package.json
```

---

## Commands

```bash
npm start         # run engine + dashboard
npm run dev       # run with hot reload (backend)
npm run build     # compile backend TypeScript
npm run ui:build  # install + build the dashboard
npm run ui:dev    # dashboard dev server with hot reload (proxies to backend)
```

---

## Risks

- **Most cheap bids lose.** 7–10¢ tokens frequently expire worthless.
- **Limits may not fill.** Bidding 7¢ when ask is 4¢ waits for sellers.
- **Both legs can't both win.** One side always goes to $0.
- **Real money.** Test with `DRY_RUN=true` first.

---

## Links

- My profile: https://polymarket.com/@odahoa  
- My activity: https://polymarket.com/@odahoa?tab=activity  
- Polymarket settings: https://polymarket.com/settings  
