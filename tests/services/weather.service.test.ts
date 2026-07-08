import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { IWeatherApiClient } from '../../src/clients/open-meteo.client';
import type { ICityRepository, IWeatherRepository } from '../../src/repositories/interfaces';
import { WeatherService } from '../../src/services/weather.service';
import type { GeoLocation, WeatherDay } from '../../src/types/weather';
import type { Clock } from '../../src/utils/clock';
import { NotFoundError } from '../../src/utils/errors';
import { makeCity, makeForecastRows, makeWeatherDay } from '../helpers/factories';

const NOW = new Date('2026-07-05T12:00:00Z');

function makeApiDays(count: number, startIso = '2026-07-05'): WeatherDay[] {
  const start = new Date(`${startIso}T00:00:00Z`);
  return Array.from({ length: count }, (_unused, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return makeWeatherDay({ date: date.toISOString().slice(0, 10) });
  });
}

const PARIS_LOCATION: GeoLocation = {
  name: 'Paris',
  latitude: 48.8566,
  longitude: 2.3522,
  country: 'France',
  countryCode: 'FR',
  admin1: 'Île-de-France',
  timezone: 'Europe/Paris',
};

describe('WeatherService', () => {
  let cityRepository: {
    findByNormalizedName: ReturnType<typeof vi.fn>;
    upsert: ReturnType<typeof vi.fn>;
    findAll: ReturnType<typeof vi.fn>;
  };
  let weatherRepository: {
    findByCityId: ReturnType<typeof vi.fn>;
    getLatestUpdatedAt: ReturnType<typeof vi.fn>;
    replaceForecasts: ReturnType<typeof vi.fn>;
  };
  let weatherApiClient: {
    geocode: ReturnType<typeof vi.fn>;
    fetchDailyForecast: ReturnType<typeof vi.fn>;
  };
  let clock: Clock;
  let service: WeatherService;

  beforeEach(() => {
    cityRepository = {
      findByNormalizedName: vi.fn(),
      upsert: vi.fn(),
      findAll: vi.fn(),
    };
    weatherRepository = {
      findByCityId: vi.fn(),
      getLatestUpdatedAt: vi.fn(),
      replaceForecasts: vi.fn().mockResolvedValue(undefined),
    };
    weatherApiClient = {
      geocode: vi.fn(),
      fetchDailyForecast: vi.fn(),
    };
    clock = { now: () => NOW };

    service = new WeatherService({
      cityRepository: cityRepository as unknown as ICityRepository,
      weatherRepository: weatherRepository as unknown as IWeatherRepository,
      weatherApiClient: weatherApiClient as unknown as IWeatherApiClient,
      clock,
      config: { cacheTtlHours: 6, forecastDays: 7 },
    });
  });

  it('serves from the database when cached data is fresh and complete (no API call)', async () => {
    cityRepository.findByNormalizedName.mockResolvedValue(makeCity());
    weatherRepository.getLatestUpdatedAt.mockResolvedValue(new Date('2026-07-05T11:00:00Z'));
    weatherRepository.findByCityId.mockResolvedValue(makeForecastRows(7));

    const result = await service.getForecast('Paris');

    expect(result.days).toHaveLength(7);
    expect(weatherApiClient.fetchDailyForecast).not.toHaveBeenCalled();
    expect(weatherApiClient.geocode).not.toHaveBeenCalled();
    expect(weatherRepository.replaceForecasts).not.toHaveBeenCalled();
  });

  it('refreshes from Open-Meteo when cached data is stale', async () => {
    cityRepository.findByNormalizedName.mockResolvedValue(makeCity());
    // 8 hours old -> older than the 6h TTL.
    weatherRepository.getLatestUpdatedAt.mockResolvedValue(new Date('2026-07-05T04:00:00Z'));
    weatherApiClient.fetchDailyForecast.mockResolvedValue(makeApiDays(7));

    const result = await service.getForecast('Paris');

    expect(weatherApiClient.fetchDailyForecast).toHaveBeenCalledTimes(1);
    expect(weatherApiClient.fetchDailyForecast).toHaveBeenCalledWith({
      latitude: 48.8566,
      longitude: 2.3522,
      days: 7,
    });
    expect(weatherRepository.replaceForecasts).toHaveBeenCalledTimes(1);
    const [cityId, inputs] = weatherRepository.replaceForecasts.mock.calls[0];
    expect(cityId).toBe(1);
    expect(inputs).toHaveLength(7);
    expect(result.days).toHaveLength(7);
    // Stale path returns freshly fetched data; it must not read stale rows back.
    expect(weatherRepository.findByCityId).not.toHaveBeenCalled();
  });

  it('refreshes when cached data is fresh but incomplete (fewer than forecastDays rows)', async () => {
    cityRepository.findByNormalizedName.mockResolvedValue(makeCity());
    weatherRepository.getLatestUpdatedAt.mockResolvedValue(new Date('2026-07-05T11:00:00Z'));
    weatherRepository.findByCityId.mockResolvedValue(makeForecastRows(3));
    weatherApiClient.fetchDailyForecast.mockResolvedValue(makeApiDays(7));

    await service.getForecast('Paris');

    expect(weatherApiClient.fetchDailyForecast).toHaveBeenCalledTimes(1);
    expect(weatherRepository.replaceForecasts).toHaveBeenCalledTimes(1);
  });

  it('treats data exactly at the TTL boundary as stale', async () => {
    cityRepository.findByNormalizedName.mockResolvedValue(makeCity());
    // Exactly 6h old -> not younger than TTL -> stale.
    weatherRepository.getLatestUpdatedAt.mockResolvedValue(new Date('2026-07-05T06:00:00Z'));
    weatherApiClient.fetchDailyForecast.mockResolvedValue(makeApiDays(7));

    await service.getForecast('Paris');

    expect(weatherApiClient.fetchDailyForecast).toHaveBeenCalledTimes(1);
  });

  it('geocodes, persists and fetches for a city seen for the first time', async () => {
    cityRepository.findByNormalizedName.mockResolvedValue(null);
    weatherApiClient.geocode.mockResolvedValue(PARIS_LOCATION);
    cityRepository.upsert.mockResolvedValue(makeCity());
    weatherApiClient.fetchDailyForecast.mockResolvedValue(makeApiDays(7));

    const result = await service.getForecast('  Paris ');

    // Raw (trimmed) name is geocoded; normalized name is the dedupe key.
    expect(weatherApiClient.geocode).toHaveBeenCalledWith('Paris');
    expect(cityRepository.upsert).toHaveBeenCalledTimes(1);
    expect(cityRepository.upsert.mock.calls[0][0]).toMatchObject({
      normalizedName: 'paris',
      name: 'Paris',
      latitude: 48.8566,
      longitude: 2.3522,
    });
    expect(weatherApiClient.fetchDailyForecast).toHaveBeenCalledTimes(1);
    expect(result.days).toHaveLength(7);
  });

  it('throws NotFoundError when geocoding returns no match', async () => {
    cityRepository.findByNormalizedName.mockResolvedValue(null);
    weatherApiClient.geocode.mockResolvedValue(null);

    await expect(service.getForecast('Nowherecity')).rejects.toBeInstanceOf(NotFoundError);
    expect(weatherApiClient.fetchDailyForecast).not.toHaveBeenCalled();
  });

  it('refreshAllTrackedCities continues past a failing city and reports a summary', async () => {
    cityRepository.findAll.mockResolvedValue([
      makeCity({ id: 1, name: 'Paris', normalizedName: 'paris' }),
      makeCity({ id: 2, name: 'Oslo', normalizedName: 'oslo' }),
    ]);
    weatherApiClient.fetchDailyForecast
      .mockResolvedValueOnce(makeApiDays(7))
      .mockRejectedValueOnce(new Error('upstream 500'));

    const summary = await service.refreshAllTrackedCities();

    expect(summary).toEqual({ total: 2, refreshed: 1, failed: 1 });
    expect(weatherRepository.replaceForecasts).toHaveBeenCalledTimes(1);
  });
});
