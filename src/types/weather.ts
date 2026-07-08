import type { ActivityRanking } from './activity';

/**
 * A resolved geographic location returned by the Open-Meteo geocoding API and
 * persisted on the `City` record.
 */
export interface GeoLocation {
  name: string;
  latitude: number;
  longitude: number;
  country?: string | undefined;
  countryCode?: string | undefined;
  admin1?: string | undefined;
  timezone?: string | undefined;
}

/**
 * Normalised weather metrics for a single calendar day. This is the shared
 * currency between the persistence layer, the weather client and the scoring
 * engine, keeping those layers decoupled from Prisma/HTTP shapes.
 *
 * Units:
 *  - temperature*: degrees Celsius (°C)
 *  - precipitationSum: millimetres (mm)
 *  - snowfallSum: centimetres (cm)
 *  - windSpeedMax: kilometres per hour (km/h)
 *  - weatherCode: WMO weather interpretation code
 */
export interface WeatherDay {
  date: string; // ISO calendar date, e.g. "2026-07-05"
  temperatureMax: number;
  temperatureMin: number;
  temperatureMean: number;
  precipitationSum: number;
  snowfallSum: number;
  windSpeedMax: number;
  weatherCode: number;
}

/**
 * The GraphQL-facing forecast DTO: raw scores plus a pre-sorted ranking list.
 */
export interface RankedForecastDay {
  date: string;
  skiingScore: number;
  surfingScore: number;
  outdoorSightseeingScore: number;
  indoorSightseeingScore: number;
  rankings: ActivityRanking[];
}
