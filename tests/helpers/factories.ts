import type { City, WeatherForecast } from '@prisma/client';

import type { WeatherDay } from '../../src/types/weather';

/** Build a `WeatherDay` with sensible neutral defaults, overridable per-field. */
export function makeWeatherDay(overrides: Partial<WeatherDay> = {}): WeatherDay {
  return {
    date: '2026-07-05',
    temperatureMax: 20,
    temperatureMin: 12,
    temperatureMean: 16,
    precipitationSum: 0,
    snowfallSum: 0,
    windSpeedMax: 10,
    weatherCode: 1,
    ...overrides,
  };
}

/** Build a persisted `City` row. */
export function makeCity(overrides: Partial<City> = {}): City {
  return {
    id: 1,
    name: 'Paris',
    normalizedName: 'paris',
    country: 'France',
    countryCode: 'FR',
    admin1: 'Île-de-France',
    latitude: 48.8566,
    longitude: 2.3522,
    timezone: 'Europe/Paris',
    createdAt: new Date('2026-07-01T00:00:00Z'),
    updatedAt: new Date('2026-07-01T00:00:00Z'),
    ...overrides,
  };
}

/** Build a persisted `WeatherForecast` row. */
export function makeForecastRow(overrides: Partial<WeatherForecast> = {}): WeatherForecast {
  return {
    id: 1,
    cityId: 1,
    date: new Date('2026-07-05T00:00:00Z'),
    temperatureMax: 20,
    temperatureMin: 12,
    temperatureMean: 16,
    precipitationSum: 0,
    snowfallSum: 0,
    windSpeedMax: 10,
    weatherCode: 1,
    createdAt: new Date('2026-07-05T06:00:00Z'),
    updatedAt: new Date('2026-07-05T06:00:00Z'),
    ...overrides,
  };
}

/** Build `count` sequential forecast rows starting at the given ISO date. */
export function makeForecastRows(count: number, startIso = '2026-07-05'): WeatherForecast[] {
  const start = new Date(`${startIso}T00:00:00Z`);
  return Array.from({ length: count }, (_unused, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return makeForecastRow({ id: index + 1, date });
  });
}
