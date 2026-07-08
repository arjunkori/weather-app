/**
 * Abstraction over the current time. Injecting a clock (instead of calling
 * `new Date()` directly) makes time-dependent logic — notably the cache
 * freshness check — deterministic and trivial to unit test.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};
