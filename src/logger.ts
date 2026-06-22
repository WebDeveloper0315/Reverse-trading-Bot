/**
 * Logging + event bus.
 *
 * Two destinations:
 *   1. Console — only "important" events (started / stopped / live order / error
 *      / kill). Routine chatter ("watching market") is suppressed so the
 *      terminal stays readable.
 *   2. Event bus — every event is emitted for the UI (WebSocket) and kept in a
 *      bounded ring buffer so a freshly-opened dashboard can backfill history.
 */

import { EventEmitter } from "node:events";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEvent {
  ts: number;
  level: LogLevel;
  /** Short machine-readable tag, e.g. "engine.started", "order.placed". */
  event: string;
  message: string;
  data?: Record<string, unknown>;
}

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

/** Events that are always worth printing to the console regardless of level. */
const IMPORTANT_EVENTS = new Set([
  "engine.started",
  "engine.stopped",
  "engine.killed",
  "order.live",
  "order.failed",
  "config.updated",
  "server.listening",
  "fatal",
]);

export class Logger extends EventEmitter {
  private readonly buffer: LogEvent[] = [];

  constructor(
    private readonly consoleLevel: LogLevel = "info",
    private readonly bufferSize = 500,
  ) {
    super();
    this.setMaxListeners(50);
  }

  log(level: LogLevel, event: string, message: string, data?: Record<string, unknown>): void {
    const entry: LogEvent = { ts: Date.now(), level, event, message, data };

    this.buffer.push(entry);
    if (this.buffer.length > this.bufferSize) this.buffer.shift();

    this.emit("log", entry);

    const important = IMPORTANT_EVENTS.has(event);
    if (important || LEVEL_RANK[level] >= LEVEL_RANK[this.consoleLevel]) {
      this.toConsole(entry);
    }
  }

  debug(event: string, message: string, data?: Record<string, unknown>): void {
    this.log("debug", event, message, data);
  }
  info(event: string, message: string, data?: Record<string, unknown>): void {
    this.log("info", event, message, data);
  }
  warn(event: string, message: string, data?: Record<string, unknown>): void {
    this.log("warn", event, message, data);
  }
  error(event: string, message: string, data?: Record<string, unknown>): void {
    this.log("error", event, message, data);
  }

  /** Recent events, newest last — used to backfill the dashboard on connect. */
  history(): LogEvent[] {
    return [...this.buffer];
  }

  private toConsole(entry: LogEvent): void {
    const iso = new Date(entry.ts).toISOString();
    const line = `[${iso}] ${entry.message}`;
    const args = entry.data ? [line, JSON.stringify(entry.data)] : [line];
    if (entry.level === "error") console.error(...args);
    else if (entry.level === "warn") console.warn(...args);
    else console.log(...args);
  }
}
