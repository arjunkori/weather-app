import type { WeatherDay } from '../types/weather';

import { clamp, linearFalloff, outdoorWeatherFactor, trapezoid } from './helpers';

/**
 * Outdoor sightseeing "comfort" in [0, 1].
 *
 * Drivers (per requirements): comfortable temperature, little rain, little wind.
 *
 * Model & assumptions:
 *  - Comfort peaks for a daily max temperature of ~18..25°C, tapering to 0 below
 *    5°C and above 35°C (trapezoid).
 *  - Rain: dry is best; comfort falls linearly to 0 by 10mm of precipitation.
 *  - Wind: calm is best; comfort falls linearly from 15 km/h to 0 by 40 km/h.
 *  - A qualitative weather-code multiplier penalises fog/snow/storms that the
 *    numeric fields alone under-represent.
 *
 * Weighting reflects that temperature dominates the "is it pleasant to walk
 * around" experience, followed by rain, then wind.
 *
 * Exposed separately from the 0-10 score because indoor sightseeing is defined
 * as the inverse of this comfort value (single source of truth).
 */
export function outdoorComfort(day: WeatherDay): number {
  const temperatureComponent = trapezoid(day.temperatureMax, 5, 18, 25, 35);
  const rainComponent = linearFalloff(day.precipitationSum, 0, 10);
  const windComponent = linearFalloff(day.windSpeedMax, 15, 40);

  const weighted =
    0.5 * temperatureComponent + 0.3 * rainComponent + 0.2 * windComponent;

  const comfort = weighted * outdoorWeatherFactor(day.weatherCode);

  return clamp(comfort, 0, 1);
}

/** Outdoor sightseeing suitability (0-10). */
export function scoreOutdoorSightseeing(day: WeatherDay): number {
  return clamp(10 * outdoorComfort(day), 0, 10);
}
