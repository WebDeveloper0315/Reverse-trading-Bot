/**
 * Time synchronization.
 *
 * Window timing for the 15-minute markets is derived from a unix timestamp
 * embedded in the market slug and compared against "now". If the local system
 * clock drifts even a few seconds, near a window boundary the bot can trade the
 * wrong window or miss it entirely. To avoid trusting the local clock we read
 * the `Date` header that Polymarket returns on every HTTP response and keep a
 * rolling offset (serverTime - localTime). All window math uses `now()` from
 * here instead of `Date.now()`.
 */

export interface TimeSyncStatus {
  offsetMs: number;
  lastSyncedAt: number | null;
  lastRttMs: number | null;
  synced: boolean;
  source: string;
}

export class TimeSync {
  private offsetMs = 0;
  private lastSyncedAt: number | null = null;
  private lastRttMs: number | null = null;
  private synced = false;

  constructor(
    private readonly host: string,
    private readonly resyncIntervalMs = 60_000,
  ) {}

  /** Corrected wall-clock time in milliseconds. */
  now(): number {
    return Date.now() + this.offsetMs;
  }

  /** Corrected unix time in whole seconds. */
  nowSeconds(): number {
    return Math.floor(this.now() / 1000);
  }

  status(): TimeSyncStatus {
    return {
      offsetMs: Math.round(this.offsetMs),
      lastSyncedAt: this.lastSyncedAt,
      lastRttMs: this.lastRttMs,
      synced: this.synced,
      source: this.host,
    };
  }

  /** Whether enough time has passed that we should re-measure the offset. */
  isStale(): boolean {
    if (this.lastSyncedAt === null) return true;
    return Date.now() - this.lastSyncedAt > this.resyncIntervalMs;
  }

  /**
   * Measure the offset against the server `Date` header. Uses the request
   * round-trip time to place the server timestamp at the midpoint of the call,
   * which keeps the estimate accurate to roughly half the RTT.
   */
  async sync(): Promise<TimeSyncStatus> {
    const started = Date.now();
    try {
      const response = await fetch(new URL("/", this.host), { method: "HEAD" });
      const finished = Date.now();
      const dateHeader = response.headers.get("date");
      if (!dateHeader) {
        // Server gave no Date header; keep prior offset but mark unsynced.
        return this.status();
      }

      const serverMs = new Date(dateHeader).getTime();
      if (Number.isNaN(serverMs)) return this.status();

      const rtt = finished - started;
      // Assume the server stamped the header at the midpoint of the round trip.
      const localMidpoint = started + rtt / 2;
      this.offsetMs = serverMs - localMidpoint;
      this.lastRttMs = rtt;
      this.lastSyncedAt = finished;
      this.synced = true;
    } catch {
      // Network hiccup — retain the last good offset rather than reverting to 0.
    }
    return this.status();
  }
}
