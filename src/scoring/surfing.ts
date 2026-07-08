import type { WeatherDay } from '../types/weather';

import { clamp, surfingWeatherFactor, trapezoid } from './helpers';

/**
 * Surfing suitability (0-10).
 *
 * Drivers (per requirements): wind, precipitation, weather conditions.
 *
 * Model & assumptions:
 *  - Open-Meteo's standard forecast API does not include wave height (that lives
 *    in the Marine API), so wind speed is used as a proxy for wave energy: some
 *    wind is required to build rideable surf, but too much "blows out" the
 *    waves and is unsafe. Ideal band ~15..30 km/h, disqualifying below ~8 or
 *    above ~55 km/h. Modelled with a trapezoid.
 *  - Heavy precipitation degrades conditions (runoff, water quality, poor
 *    visibility). Light rain is tolerable; a multiplicative penalty grows from
 *    5mm and caps at ~40% reduction by 25mm.
 *  - Weather code applies a further multiplier: thunderstorms are effectively
 *    disqualifying, snow/cold is poor.
 */
export function scoreSurfing(day: WeatherDay): number {
  const windComponent = trapezoid(day.windSpeedMax, 8, 15, 30, 55);

  const rainPenalty = clamp((day.precipitationSum - 5) / (25 - 5), 0, 1) * 0.6;
  const rainFactor = 1 - rainPenalty;

  const weatherFactor = surfingWeatherFactor(day.weatherCode);

  return clamp(10 * windComponent * rainFactor * weatherFactor, 0, 10);
}
