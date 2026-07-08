import axios, { type AxiosInstance } from 'axios';
import { z } from 'zod';

import { env } from '../config/env';
import type { GeoLocation, WeatherDay } from '../types/weather';
import { ExternalServiceError } from '../utils/errors';
import { createLogger } from '../utils/logger';

const log = createLogger('open-meteo-client');

/**
 * Abstraction over the Open-Meteo API. Depending on the interface (not the
 * concrete implementation) lets the weather service be unit-tested with a fake
 * client and lets us swap providers without touching business logic.
 */
export interface IWeatherApiClient {
  /** Resolve a free-text place name to coordinates, or null if not found. */
  geocode(cityName: string): Promise<GeoLocation | null>;
  /** Fetch the daily forecast for a coordinate. */
  fetchDailyForecast(input: ForecastRequest): Promise<WeatherDay[]>;
}

export interface ForecastRequest {
  latitude: number;
  longitude: number;
  days: number;
}

export interface OpenMeteoClientConfig {
  geocodingUrl: string;
  forecastUrl: string;
  timeoutMs: number;
}

// --- Response validation schemas -------------------------------------------

const GeocodingResultSchema = z.object({
  name: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  country: z.string().optional(),
  country_code: z.string().optional(),
  admin1: z.string().optional(),
  timezone: z.string().optional(),
});

const GeocodingResponseSchema = z.object({
  results: z.array(GeocodingResultSchema).optional(),
});

const nullableNumber = z
  .number()
  .nullable()
  .transform((value) => value ?? 0);

const DailyForecastSchema = z.object({
  time: z.array(z.string()),
  temperature_2m_max: z.array(nullableNumber),
  temperature_2m_min: z.array(nullableNumber),
  temperature_2m_mean: z.array(nullableNumber),
  precipitation_sum: z.array(nullableNumber),
  snowfall_sum: z.array(nullableNumber),
  wind_speed_10m_max: z.array(nullableNumber),
  weather_code: z.array(z.number().nullable().transform((value) => value ?? 0)),
});

const ForecastResponseSchema = z.object({
  daily: DailyForecastSchema,
});

const DAILY_VARIABLES = [
  'temperature_2m_max',
  'temperature_2m_min',
  'temperature_2m_mean',
  'precipitation_sum',
  'snowfall_sum',
  'wind_speed_10m_max',
  'weather_code',
].join(',');

/**
 * Concrete Open-Meteo client. Units are requested/assumed as: °C, mm, cm, km/h.
 */
export class OpenMeteoClient implements IWeatherApiClient {
  private readonly http: AxiosInstance;

  constructor(
    private readonly config: OpenMeteoClientConfig,
    http?: AxiosInstance,
  ) {
    this.http =
      http ??
      axios.create({
        timeout: config.timeoutMs,
        headers: { Accept: 'application/json' },
      });
  }

  async geocode(cityName: string): Promise<GeoLocation | null> {
    const data = await this.get(this.config.geocodingUrl, {
      name: cityName,
      count: 1,
      language: 'en',
      format: 'json',
    });

    const parsed = GeocodingResponseSchema.safeParse(data);
    if (!parsed.success) {
      throw new ExternalServiceError('Unexpected geocoding response shape', {
        details: parsed.error.flatten(),
      });
    }

    const first = parsed.data.results?.[0];
    if (!first) {
      return null;
    }

    return {
      name: first.name,
      latitude: first.latitude,
      longitude: first.longitude,
      country: first.country,
      countryCode: first.country_code,
      admin1: first.admin1,
      timezone: first.timezone,
    };
  }

  async fetchDailyForecast(input: ForecastRequest): Promise<WeatherDay[]> {
    const data = await this.get(this.config.forecastUrl, {
      latitude: input.latitude,
      longitude: input.longitude,
      daily: DAILY_VARIABLES,
      timezone: 'auto',
      forecast_days: input.days,
    });

    const parsed = ForecastResponseSchema.safeParse(data);
    if (!parsed.success) {
      throw new ExternalServiceError('Unexpected forecast response shape', {
        details: parsed.error.flatten(),
      });
    }

    return this.toWeatherDays(parsed.data.daily);
  }

  /** Zip Open-Meteo's parallel arrays into row-oriented WeatherDay objects. */
  private toWeatherDays(daily: z.infer<typeof DailyForecastSchema>): WeatherDay[] {
    const days: WeatherDay[] = [];

    for (let i = 0; i < daily.time.length; i += 1) {
      const date = daily.time[i];
      const temperatureMax = daily.temperature_2m_max[i];
      const temperatureMin = daily.temperature_2m_min[i];
      const temperatureMean = daily.temperature_2m_mean[i];
      const precipitationSum = daily.precipitation_sum[i];
      const snowfallSum = daily.snowfall_sum[i];
      const windSpeedMax = daily.wind_speed_10m_max[i];
      const weatherCode = daily.weather_code[i];

      // Guard against ragged arrays (missing index in any series).
      if (
        date === undefined ||
        temperatureMax === undefined ||
        temperatureMin === undefined ||
        temperatureMean === undefined ||
        precipitationSum === undefined ||
        snowfallSum === undefined ||
        windSpeedMax === undefined ||
        weatherCode === undefined
      ) {
        continue;
      }

      days.push({
        date,
        temperatureMax,
        temperatureMin,
        temperatureMean,
        precipitationSum,
        snowfallSum,
        windSpeedMax,
        weatherCode,
      });
    }

    return days;
  }

  private async get(url: string, params: Record<string, unknown>): Promise<unknown> {
    try {
      const response = await this.http.get(url, { params });
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        log.error(
          { url, status: error.response?.status, code: error.code },
          'Open-Meteo request failed',
        );
        throw new ExternalServiceError('Failed to reach Open-Meteo', {
          details: { status: error.response?.status, code: error.code },
        });
      }
      throw error;
    }
  }
}

/** Default client wired from environment configuration. */
export function createOpenMeteoClient(http?: AxiosInstance): OpenMeteoClient {
  return new OpenMeteoClient(
    {
      geocodingUrl: env.OPEN_METEO_GEOCODING_URL,
      forecastUrl: env.OPEN_METEO_FORECAST_URL,
      timeoutMs: env.OPEN_METEO_TIMEOUT_MS,
    },
    http,
  );
}
