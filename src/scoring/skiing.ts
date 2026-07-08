import type { WeatherDay } from '../types/weather';

import { clamp, trapezoid } from './helpers';

/**
 * Skiing suitability (0-10).
 *
 * Drivers (per requirements): temperature, snowfall, wind.
 *
 * Model & assumptions:
 *  - Snow is the dominant factor. Fresh snowfall is best; when no fresh snow
 *    falls but it is at/below freezing we assume an existing snow base and grant
 *    partial credit. `snowfallSum` is in cm; ~8cm+ of fresh snow is treated as
 *    ideal.
 *  - Temperature has an ideal band of roughly -10°C..0°C (cold enough to keep
 *    snow, not brutally cold). Above ~8°C snow melts and quality collapses;
 *    below ~-25°C it is dangerously cold. Modelled with a trapezoid on the
 *    daily max temperature (daytime conditions).
 *  - Wind is a multiplicative penalty: strong wind closes lifts and creates
 *    poor visibility. No penalty up to 30 km/h, scaling to a full penalty at
 *    70 km/h.
 */
export function scoreSkiing(day: WeatherDay): number {
  const freshSnow = clamp(day.snowfallSum / 8, 0, 1);
  const hasBase = day.temperatureMax <= 0 ? 0.3 : 0;
  const snowComponent = Math.max(freshSnow, hasBase);

  const temperatureComponent = trapezoid(day.temperatureMax, -25, -10, 0, 8);

  const windPenalty = clamp((day.windSpeedMax - 30) / (70 - 30), 0, 1);
  const windFactor = 1 - windPenalty;

  const base = 0.6 * snowComponent + 0.4 * temperatureComponent;

  return clamp(10 * base * windFactor, 0, 10);
}
