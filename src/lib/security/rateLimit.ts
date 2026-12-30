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

// Phase 6: Read, analytics, and delete endpoint rate limiters (modular in-memory store)
export const API_READ_RATE_LIMIT = 120;
export const API_ANALYTICS_RATE_LIMIT = 30;
export const API_DELETE_RATE_LIMIT = 30;
export const API_STANDARD_WINDOW_MS = 60_000;

export const apiReadRateLimiter = new RateLimiter(
  new InMemorySlidingWindowStore(),
  API_READ_RATE_LIMIT,
  API_STANDARD_WINDOW_MS
);

export const apiAnalyticsRateLimiter = new RateLimiter(
  new InMemorySlidingWindowStore(),
  API_ANALYTICS_RATE_LIMIT,
  API_STANDARD_WINDOW_MS
);

export const apiDeleteRateLimiter = new RateLimiter(
  new InMemorySlidingWindowStore(),
  API_DELETE_RATE_LIMIT,
  API_STANDARD_WINDOW_MS
);

export function buildRateLimitHeaders(
  decision: RateLimitDecision
): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(decision.remaining),
    "X-RateLimit-Reset": String(Math.ceil(decision.resetAtMs / 1000)),
  };
}

// Phase 4: AI Code Review rate limits (6/min burst, 30/day default quota)
export const AI_BURST_RATE_LIMIT = 6;
export const AI_BURST_RATE_WINDOW_MS = 60_000;
export const AI_DAILY_RATE_LIMIT = 30;
export const AI_DAILY_RATE_WINDOW_MS = 86_400_000;

export const aiBurstRateLimiter = new RateLimiter(
  new InMemorySlidingWindowStore(),
  AI_BURST_RATE_LIMIT,
  AI_BURST_RATE_WINDOW_MS
);

export const aiDailyRateLimiter = new RateLimiter(
  new InMemorySlidingWindowStore(),
  AI_DAILY_RATE_LIMIT,
  AI_DAILY_RATE_WINDOW_MS
);

export interface AIRateLimitOutcome {
  allowed: boolean;
  window: "burst" | "daily";
  decision: RateLimitDecision;
}

/**
 * Checks per-user burst (6/min) and daily (30/day) limits for AI code reviews.
 * Uses a separate store instance when a custom daily limit is provided.
 */
export async function checkAIReviewRateLimits(
  userId: string,
  options?: {
    burstLimiter?: RateLimiter;
    dailyLimiter?: RateLimiter;
    nowMs?: number;
  }
): Promise<AIRateLimitOutcome> {
  const burstLimiter = options?.burstLimiter ?? aiBurstRateLimiter;
  const dailyLimiter = options?.dailyLimiter ?? aiDailyRateLimiter;
  const nowMs = options?.nowMs ?? Date.now();

  const burstDecision = await burstLimiter.check(`ai-burst:${userId}`, nowMs);
  if (!burstDecision.allowed) {
    return { allowed: false, window: "burst", decision: burstDecision };
  }

  const dailyDecision = await dailyLimiter.check(`ai-daily:${userId}`, nowMs);
  if (!dailyDecision.allowed) {
    return { allowed: false, window: "daily", decision: dailyDecision };
  }

  return { allowed: true, window: "burst", decision: burstDecision };
}
