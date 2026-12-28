/**
 * Modular rate limiter with a pluggable storage interface so an external
 * store (e.g. Upstash Redis) can replace the in-memory sliding-window store
 * without changing API route handlers.
 */
export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export interface RateLimiterStore {
  consume(
    key: string,
    limit: number,
    windowMs: number,
    nowMs?: number
  ): Promise<RateLimitDecision> | RateLimitDecision;
  reset?(key?: string): void;
}

export class InMemorySlidingWindowStore implements RateLimiterStore {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxKeys: number;

  constructor(maxKeys = 5000) {
    this.maxKeys = maxKeys;
  }

  consume(
    key: string,
    limit: number,
    windowMs: number,
    nowMs = Date.now()
  ): RateLimitDecision {
    const windowStart = nowMs - windowMs;
    const existing = this.buckets.get(key) ?? [];
    const active = existing.filter((ts) => ts > windowStart);

    if (active.length >= limit) {
      const oldestTs = active[0] ?? nowMs;
      const resetAtMs = oldestTs + windowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((resetAtMs - nowMs) / 1000)
      );
      this.buckets.set(key, active);
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetAtMs,
        retryAfterSeconds,
      };
    }

    active.push(nowMs);
    this.buckets.set(key, active);

    // Prevent unbounded memory growth across many unique keys
    if (this.buckets.size > this.maxKeys) {
      for (const [k, timestamps] of this.buckets.entries()) {
        if (timestamps.every((ts) => ts <= windowStart)) {
          this.buckets.delete(k);
        }
        if (this.buckets.size <= this.maxKeys) break;
      }
    }

    const oldestTs = active[0] ?? nowMs;
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - active.length),
      resetAtMs: oldestTs + windowMs,
      retryAfterSeconds: 0,
    };
  }

  reset(key?: string): void {
    if (key) {
      this.buckets.delete(key);
    } else {
      this.buckets.clear();
    }
  }
}

export class RateLimiter {
  constructor(
    private readonly store: RateLimiterStore,
    private readonly limit: number,
    private readonly windowMs: number
  ) {}

  async check(key: string, nowMs = Date.now()): Promise<RateLimitDecision> {
    return await this.store.consume(key, this.limit, this.windowMs, nowMs);
  }

  reset(key?: string): void {
    this.store.reset?.(key);
  }
}

export const SUBMISSION_RATE_LIMIT = 20;
export const SUBMISSION_RATE_WINDOW_MS = 60_000;

export const submissionRateLimiter = new RateLimiter(
  new InMemorySlidingWindowStore(),
  SUBMISSION_RATE_LIMIT,
  SUBMISSION_RATE_WINDOW_MS
);
