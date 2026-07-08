import type { IWeatherApiClient } from '../clients/open-meteo.client';
import type {
  City,
  ICityRepository,
  IWeatherRepository,
  WeatherForecast,
  WeatherForecastUpsertInput,
} from '../repositories/interfaces';
import type { WeatherDay } from '../types/weather';
import { normalizeCityName } from '../utils/city';
import type { Clock } from '../utils/clock';
import { formatDateOnly, hoursBetween, toUtcDateOnly } from '../utils/date';
import { NotFoundError } from '../utils/errors';
import { createLogger } from '../utils/logger';

const log = createLogger('weather-service');

export interface WeatherServiceConfig {
  /** Data older than this many hours is refreshed from Open-Meteo. */
  cacheTtlHours: number;
  /** Number of forecast days to fetch/serve. */
  forecastDays: number;
}

export interface WeatherServiceDeps {
  cityRepository: ICityRepository;
  weatherRepository: IWeatherRepository;
  weatherApiClient: IWeatherApiClient;
  clock: Clock;
  config: WeatherServiceConfig;
}

export interface CityForecast {
  city: City;
  days: WeatherDay[];
}

export interface RefreshSummary {
  total: number;
  refreshed: number;
  failed: number;
}

/**
 * Owns weather data acquisition and the read-through cache / refresh strategy.
 *
 * Strategy (see README for the full rationale):
 *  1. Resolve the city (geocode + persist on first sight; dedupe thereafter).
 *  2. If the newest stored forecast is younger than the TTL (default 6h) AND we
 *     have a full set of days, serve straight from Postgres (no API call).
 *  3. Otherwise refresh from Open-Meteo, persist, and serve the fresh data.
 *
 * A background cron job calls `refreshAllTrackedCities` on the same TTL cadence
 * so popular cities stay warm and requests rarely pay the refresh latency.
 */
export class WeatherService {
  private readonly cityRepository: ICityRepository;
  private readonly weatherRepository: IWeatherRepository;
  private readonly weatherApiClient: IWeatherApiClient;
  private readonly clock: Clock;
  private readonly config: WeatherServiceConfig;

  constructor(deps: WeatherServiceDeps) {
    this.cityRepository = deps.cityRepository;
    this.weatherRepository = deps.weatherRepository;
    this.weatherApiClient = deps.weatherApiClient;
    this.clock = deps.clock;
    this.config = deps.config;
  }

  /**
   * Return up-to-date weather for a city, using the database when the cached
   * data is still fresh and only calling Open-Meteo when it is stale/missing.
   */
  async getForecast(cityName: string): Promise<CityForecast> {
    const normalizedName = normalizeCityName(cityName);
    if (normalizedName.length === 0) {
      throw new NotFoundError('A non-empty city name is required');
    }

    const existing = await this.cityRepository.findByNormalizedName(normalizedName);

    if (existing) {
      const latestUpdatedAt = await this.weatherRepository.getLatestUpdatedAt(existing.id);

      if (this.isFresh(latestUpdatedAt)) {
        const rows = await this.weatherRepository.findByCityId(existing.id);
        if (rows.length >= this.config.forecastDays) {
          log.debug({ city: existing.name, cityId: existing.id }, 'Cache hit (fresh)');
          return { city: existing, days: rows.map(toWeatherDay) };
        }
      }

      log.info({ city: existing.name, cityId: existing.id }, 'Cache stale/incomplete, refreshing');
      const days = await this.refreshCity(existing);
      return { city: existing, days };
    }

    // First time we have seen this city: geocode, persist, then fetch.
    const city = await this.resolveNewCity(normalizedName, cityName);
    const days = await this.refreshCity(city);
    return { city, days };
  }

  /** Fetch fresh data for a known city from Open-Meteo and persist it. */
  async refreshCity(city: City): Promise<WeatherDay[]> {
    log.info({ city: city.name, cityId: city.id }, 'Refreshing weather from Open-Meteo');

    const days = await this.weatherApiClient.fetchDailyForecast({
      latitude: city.latitude,
      longitude: city.longitude,
      days: this.config.forecastDays,
    });

    await this.weatherRepository.replaceForecasts(city.id, days.map(toUpsertInput));
    return days;
  }

  /**
   * Refresh every tracked city. Used by the scheduled background job. Cities are
   * refreshed sequentially to stay well within Open-Meteo's fair-use limits; a
   * failure for one city does not abort the rest.
   */
  async refreshAllTrackedCities(): Promise<RefreshSummary> {
    const cities = await this.cityRepository.findAll();
    let refreshed = 0;
    let failed = 0;

    for (const city of cities) {
      try {
        await this.refreshCity(city);
        refreshed += 1;
      } catch (error) {
        failed += 1;
        log.error({ err: error, city: city.name, cityId: city.id }, 'Failed to refresh city');
      }
    }

    log.info({ total: cities.length, refreshed, failed }, 'Completed scheduled refresh');
    return { total: cities.length, refreshed, failed };
  }

  private async resolveNewCity(normalizedName: string, rawName: string): Promise<City> {
    const location = await this.weatherApiClient.geocode(rawName.trim());
    if (!location) {
      throw new NotFoundError(`Could not find a city matching "${rawName.trim()}"`);
    }

    return this.cityRepository.upsert({
      normalizedName,
      name: location.name,
      latitude: location.latitude,
      longitude: location.longitude,
      country: location.country,
      countryCode: location.countryCode,
      admin1: location.admin1,
      timezone: location.timezone,
    });
  }

  private isFresh(latestUpdatedAt: Date | null): boolean {
    if (!latestUpdatedAt) return false;
    return hoursBetween(latestUpdatedAt, this.clock.now()) < this.config.cacheTtlHours;
  }
}

/** Map a persisted forecast row into the domain `WeatherDay` shape. */
function toWeatherDay(row: WeatherForecast): WeatherDay {
  return {
    date: formatDateOnly(row.date),
    temperatureMax: row.temperatureMax,
    temperatureMin: row.temperatureMin,
    temperatureMean: row.temperatureMean,
    precipitationSum: row.precipitationSum,
    snowfallSum: row.snowfallSum,
    windSpeedMax: row.windSpeedMax,
    weatherCode: row.weatherCode,
  };
}

/** Map a domain `WeatherDay` into the repository upsert input. */
function toUpsertInput(day: WeatherDay): WeatherForecastUpsertInput {
  return {
    date: toUtcDateOnly(day.date),
    temperatureMax: day.temperatureMax,
    temperatureMin: day.temperatureMin,
    temperatureMean: day.temperatureMean,
    precipitationSum: day.precipitationSum,
    snowfallSum: day.snowfallSum,
    windSpeedMax: day.windSpeedMax,
    weatherCode: day.weatherCode,
  };
}
