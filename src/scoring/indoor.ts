import type { WeatherDay } from '../types/weather';

import { clamp } from './helpers';
import { outdoorComfort } from './outdoor';

/**
 * Indoor sightseeing suitability (0-10).
 *
 * Per requirements, indoor sightseeing is the inverse of outdoor conditions:
 * the less pleasant it is to be outside, the more attractive indoor activities
 * (museums, galleries, ...) become. We therefore define it directly as the
 * complement of outdoor comfort so the two always sum to 10 for a given day.
 *
 * Consequence (intentional): on a perfect-weather day indoor sightseeing ranks
 * last — exactly the behaviour a recommendation product wants.
 */
export function scoreIndoorSightseeing(day: WeatherDay): number {
  return clamp(10 * (1 - outdoorComfort(day)), 0, 10);
}
