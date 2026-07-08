/**
 * GraphQL SDL (Schema Definition Language) for the service.
 *
 * The `forecast` query is the single required entry point; `health` is included
 * as a lightweight liveness probe useful for orchestration / load balancers.
 */
export const typeDefs = /* GraphQL */ `
  """
  A recommendable activity.
  """
  enum Activity {
    SKIING
    SURFING
    OUTDOOR_SIGHTSEEING
    INDOOR_SIGHTSEEING
  }

  """
  An activity paired with its suitability score for a given day.
  """
  type ActivityRanking {
    activity: Activity!
    "Suitability score from 0 (unsuitable) to 10 (ideal)."
    score: Float!
  }

  """
  Ranked activity forecast for a single calendar day.
  """
  type Forecast {
    "Calendar date in ISO 8601 format (YYYY-MM-DD)."
    date: String!
    "Skiing suitability score (0-10)."
    skiingScore: Float!
    "Surfing suitability score (0-10)."
    surfingScore: Float!
    "Outdoor sightseeing suitability score (0-10)."
    outdoorSightseeingScore: Float!
    "Indoor sightseeing suitability score (0-10)."
    indoorSightseeingScore: Float!
    "All activities for this day, sorted from most to least suitable."
    rankings: [ActivityRanking!]!
  }

  type Query {
    "Liveness probe. Returns \\"ok\\" when the service is up."
    health: String!

    """
    Ranked activity forecast for the next 7 days for the given city or town.
    Data is served from PostgreSQL and refreshed from Open-Meteo when stale.
    """
    forecast(city: String!): [Forecast!]!
  }
`;
