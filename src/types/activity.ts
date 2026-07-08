/**
 * The four activities we rank. The string values match the GraphQL `Activity`
 * enum so no translation layer is required between the domain and the API.
 */
export const Activity = {
  SKIING: 'SKIING',
  SURFING: 'SURFING',
  OUTDOOR_SIGHTSEEING: 'OUTDOOR_SIGHTSEEING',
  INDOOR_SIGHTSEEING: 'INDOOR_SIGHTSEEING',
} as const;

export type Activity = (typeof Activity)[keyof typeof Activity];

/** Stable iteration order used when building ranking arrays. */
export const ACTIVITIES: readonly Activity[] = [
  Activity.SKIING,
  Activity.SURFING,
  Activity.OUTDOOR_SIGHTSEEING,
  Activity.INDOOR_SIGHTSEEING,
];

/** A single activity's suitability score (0-10) for a given day. */
export interface ActivityRanking {
  activity: Activity;
  score: number;
}
