import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OpenMeteoClient } from '../../src/clients/open-meteo.client';
import { ExternalServiceError } from '../../src/utils/errors';

const config = {
  geocodingUrl: 'https://geo.test/search',
  forecastUrl: 'https://forecast.test/forecast',
  timeoutMs: 1000,
};

describe('OpenMeteoClient', () => {
  let http: { get: ReturnType<typeof vi.fn> };
  let client: OpenMeteoClient;

  beforeEach(() => {
    http = { get: vi.fn() };
    client = new OpenMeteoClient(config, http as never);
  });

  describe('geocode', () => {
    it('maps the first result to a GeoLocation and sends the expected params', async () => {
      http.get.mockResolvedValue({
        data: {
          results: [
            {
              name: 'Paris',
              latitude: 48.85,
              longitude: 2.35,
              country: 'France',
              country_code: 'FR',
              admin1: 'Île-de-France',
              timezone: 'Europe/Paris',
            },
          ],
        },
      });

      const location = await client.geocode('Paris');

      expect(http.get).toHaveBeenCalledWith('https://geo.test/search', {
        params: { name: 'Paris', count: 1, language: 'en', format: 'json' },
      });
      expect(location).toEqual({
        name: 'Paris',
        latitude: 48.85,
        longitude: 2.35,
        country: 'France',
        countryCode: 'FR',
        admin1: 'Île-de-France',
        timezone: 'Europe/Paris',
      });
    });

    it('returns null when there are no matches', async () => {
      http.get.mockResolvedValueOnce({ data: { results: [] } });
      expect(await client.geocode('x')).toBeNull();

      http.get.mockResolvedValueOnce({ data: {} });
      expect(await client.geocode('x')).toBeNull();
    });

    it('throws ExternalServiceError on an unexpected response shape', async () => {
      http.get.mockResolvedValue({ data: { results: [{ name: 'Paris' }] } });
      await expect(client.geocode('Paris')).rejects.toBeInstanceOf(ExternalServiceError);
    });
  });

  describe('fetchDailyForecast', () => {
    it('zips daily arrays into WeatherDay rows and requests the right params', async () => {
      http.get.mockResolvedValue({
        data: {
          daily: {
            time: ['2026-07-05', '2026-07-06'],
            temperature_2m_max: [20, 22],
            temperature_2m_min: [10, 11],
            temperature_2m_mean: [15, 16],
            precipitation_sum: [0, 2],
            snowfall_sum: [0, 0],
            wind_speed_10m_max: [12, 15],
            weather_code: [1, 3],
          },
        },
      });

      const days = await client.fetchDailyForecast({ latitude: 1, longitude: 2, days: 2 });

      expect(days).toHaveLength(2);
      expect(days[0]).toEqual({
        date: '2026-07-05',
        temperatureMax: 20,
        temperatureMin: 10,
        temperatureMean: 15,
        precipitationSum: 0,
        snowfallSum: 0,
        windSpeedMax: 12,
        weatherCode: 1,
      });

      const call = http.get.mock.calls[0];
      expect(call?.[0]).toBe('https://forecast.test/forecast');
      expect(call?.[1].params).toMatchObject({
        latitude: 1,
        longitude: 2,
        timezone: 'auto',
        forecast_days: 2,
      });
    });

    it('coerces null metric values to 0', async () => {
      http.get.mockResolvedValue({
        data: {
          daily: {
            time: ['2026-07-05'],
            temperature_2m_max: [null],
            temperature_2m_min: [null],
            temperature_2m_mean: [null],
            precipitation_sum: [null],
            snowfall_sum: [null],
            wind_speed_10m_max: [null],
            weather_code: [null],
          },
        },
      });

      const days = await client.fetchDailyForecast({ latitude: 1, longitude: 2, days: 1 });

      expect(days[0]?.precipitationSum).toBe(0);
      expect(days[0]?.weatherCode).toBe(0);
    });

    it('throws ExternalServiceError when `daily` is missing', async () => {
      http.get.mockResolvedValue({ data: {} });
      await expect(
        client.fetchDailyForecast({ latitude: 1, longitude: 2, days: 1 }),
      ).rejects.toBeInstanceOf(ExternalServiceError);
    });
  });

  it('wraps axios transport errors as ExternalServiceError', async () => {
    const axiosError = Object.assign(new Error('boom'), {
      isAxiosError: true,
      response: { status: 500 },
      code: 'ERR_BAD_RESPONSE',
    });
    http.get.mockRejectedValue(axiosError);

    await expect(client.geocode('Paris')).rejects.toBeInstanceOf(ExternalServiceError);
  });
});
