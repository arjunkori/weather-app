/**
 * Small, dependency-free math helpers shared by the scoring functions.
 *
 * The scoring model is intentionally built from a couple of simple, well-tested
 * primitives (clamp / trapezoid / falloff) rather than bespoke arithmetic in
 * each activity, which keeps every activity's scoring readable and auditable.
 */

/** Constrain `value` to the inclusive range [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/** Round to a single decimal place (the resolution we expose to clients). */
export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Trapezoidal membership function returning a value in [0, 1].
 *
 *        1 |        ______
 *          |       /      \
 *        0 |______/        \______
 *              a   b      c   d
 *
 * - `<= a` or `>= d` -> 0 (fully unsuitable)
 * - `b..c`           -> 1 (ideal band)
 * - ramps linearly on the shoulders a..b and c..d
 *
 * Requires a <= b <= c <= d.
 */
export function trapezoid(x: number, a: number, b: number, c: number, d: number): number {
  if (x <= a || x >= d) return 0;
  if (x >= b && x <= c) return 1;
  if (x < b) return (x - a) / (b - a);
  return (d - x) / (d - c);
}

/**
 * Monotonically decreasing ramp in [0, 1]:
 * - `<= start` -> 1
 * - `>= end`   -> 0
 * - linear in between.
 *
 * Handy for "less is better" metrics (rain, wind for sightseeing).
 * Requires start < end.
 */
export function linearFalloff(x: number, start: number, end: number): number {
  if (x <= start) return 1;
  if (x >= end) return 0;
  return (end - x) / (end - start);
}

/**
 * Qualitative penalty for outdoor comfort based on the WMO weather code,
 * capturing conditions that the numeric temperature/rain/wind fields do not
 * fully express (thunderstorms, fog, freezing/snow conditions).
 * Returns a multiplier in [0, 1].
 */
export function outdoorWeatherFactor(weatherCode: number): number {
  if (isThunderstorm(weatherCode)) return 0.2;
  if (isFog(weatherCode)) return 0.7;
  if (isFreezing(weatherCode)) return 0.7;
  if (isSnow(weatherCode)) return 0.75;
  return 1;
}

/**
 * Qualitative penalty for surfing based on the WMO weather code. Thunderstorms
 * are effectively disqualifying (lightning + water), snow/cold is poor.
 * Returns a multiplier in [0, 1].
 */
export function surfingWeatherFactor(weatherCode: number): number {
  if (isThunderstorm(weatherCode)) return 0.15;
  if (isSnow(weatherCode) || isFreezing(weatherCode)) return 0.6;
  if (isFog(weatherCode)) return 0.85;
  return 1;
}

export function isThunderstorm(code: number): boolean {
  return code === 95 || code === 96 || code === 99;
}

export function isFog(code: number): boolean {
  return code === 45 || code === 48;
}

export function isFreezing(code: number): boolean {
  return code === 56 || code === 57 || code === 66 || code === 67;
}

export function isSnow(code: number): boolean {
  return (code >= 71 && code <= 77) || code === 85 || code === 86;
}
