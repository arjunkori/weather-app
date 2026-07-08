import { ACTIVITIES, Activity, type ActivityRanking } from '../types/activity';
import type { WeatherDay } from '../types/weather';

import { round1 } from './helpers';
import { scoreIndoorSightseeing } from './indoor';
import { scoreOutdoorSightseeing } from './outdoor';
import { scoreSkiing } from './skiing';
import { scoreSurfing } from './surfing';

export interface DayScores {
  skiingScore: number;
  surfingScore: number;
  outdoorSightseeingScore: number;
  indoorSightseeingScore: number;
}

/**
 * Compute all four activity scores for a single weather day. Scores are rounded
 * to one decimal place — the resolution exposed to API clients.
 */
export function scoreWeatherDay(day: WeatherDay): DayScores {
  return {
    skiingScore: round1(scoreSkiing(day)),
    surfingScore: round1(scoreSurfing(day)),
    outdoorSightseeingScore: round1(scoreOutdoorSightseeing(day)),
    indoorSightseeingScore: round1(scoreIndoorSightseeing(day)),
  };
}

/**
 * Produce the activities ranked from most to least suitable. Ties are broken
 * deterministically by the canonical `ACTIVITIES` order so the output is stable.
 */
export function rankActivities(scores: DayScores): ActivityRanking[] {
  const byActivity: Record<Activity, number> = {
    [Activity.SKIING]: scores.skiingScore,
    [Activity.SURFING]: scores.surfingScore,
    [Activity.OUTDOOR_SIGHTSEEING]: scores.outdoorSightseeingScore,
    [Activity.INDOOR_SIGHTSEEING]: scores.indoorSightseeingScore,
  };

  return ACTIVITIES.map((activity) => ({ activity, score: byActivity[activity] })).sort(
    (a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return ACTIVITIES.indexOf(a.activity) - ACTIVITIES.indexOf(b.activity);
    },
  );
}

export { scoreSkiing } from './skiing';
export { scoreSurfing } from './surfing';
export { scoreOutdoorSightseeing, outdoorComfort } from './outdoor';
export { scoreIndoorSightseeing } from './indoor';
