import type { City, WeatherForecast } from '@prisma/client';

export type { City, WeatherForecast };

/** Data required to create or update a `City` record. */
export interface UpsertCityInput {
  normalizedName: string;
  name: string;
  latitude: number;
  longitude: number;
  country?: string | undefined;
  countryCode?: string | undefined;
  admin1?: string | undefined;
  timezone?: string | undefined;
}

/** A single day's persisted weather metrics (date stored as a DATE). */
export interface WeatherForecastUpsertInput {
  date: Date;
  temperatureMax: number;
  temperatureMin: number;
  temperatureMean: number;
  precipitationSum: number;
  snowfallSum: number;
  windSpeedMax: number;
  weatherCode: number;
}

/**
 * Persistence boundary for cities. The service layer depends on this interface,
 * never on Prisma directly (Repository Pattern + Dependency Inversion).
 */
export interface ICityRepository {
  findByNormalizedName(normalizedName: string): Promise<City | null>;
  upsert(input: UpsertCityInput): Promise<City>;
  findAll(): Promise<City[]>;
}

/** Persistence boundary for weather forecasts. */
export interface IWeatherRepository {
  findByCityId(cityId: number): Promise<WeatherForecast[]>;
  /** Timestamp of the most recently written forecast row for a city. */
  getLatestUpdatedAt(cityId: number): Promise<Date | null>;
  /** Idempotently upsert the provided days for a city in a single transaction. */
  replaceForecasts(cityId: number, forecasts: WeatherForecastUpsertInput[]): Promise<void>;
}
