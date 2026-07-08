import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WeatherRepository } from '../../src/repositories/weather.repository';
import type { WeatherForecastUpsertInput } from '../../src/repositories/interfaces';

function makeInput(overrides: Partial<WeatherForecastUpsertInput> = {}): WeatherForecastUpsertInput {
  return {
    date: new Date('2026-07-05T00:00:00Z'),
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

describe('WeatherRepository', () => {
  let prisma: {
    weatherForecast: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let repo: WeatherRepository;

  beforeEach(() => {
    prisma = {
      weatherForecast: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        upsert: vi.fn(),
      },
      $transaction: vi.fn().mockResolvedValue([]),
    };
    repo = new WeatherRepository(prisma as never);
  });

  it('findByCityId returns rows for the city ordered by date ascending', async () => {
    prisma.weatherForecast.findMany.mockResolvedValue([]);

    await repo.findByCityId(42);

    expect(prisma.weatherForecast.findMany).toHaveBeenCalledWith({
      where: { cityId: 42 },
      orderBy: { date: 'asc' },
    });
  });

  it('getLatestUpdatedAt returns the newest updatedAt timestamp', async () => {
    const updatedAt = new Date('2026-07-05T06:00:00Z');
    prisma.weatherForecast.findFirst.mockResolvedValue({ updatedAt });

    const result = await repo.getLatestUpdatedAt(42);

    expect(prisma.weatherForecast.findFirst).toHaveBeenCalledWith({
      where: { cityId: 42 },
      orderBy: { updatedAt: 'desc' },
      select: { updatedAt: true },
    });
    expect(result).toBe(updatedAt);
  });

  it('getLatestUpdatedAt returns null when no rows exist', async () => {
    prisma.weatherForecast.findFirst.mockResolvedValue(null);

    expect(await repo.getLatestUpdatedAt(42)).toBeNull();
  });

  it('replaceForecasts upserts every day keyed on (cityId, date) in one transaction', async () => {
    prisma.weatherForecast.upsert.mockImplementation((args: unknown) => args);

    const inputs = [
      makeInput({ date: new Date('2026-07-05T00:00:00Z') }),
      makeInput({ date: new Date('2026-07-06T00:00:00Z') }),
    ];

    await repo.replaceForecasts(1, inputs);

    expect(prisma.weatherForecast.upsert).toHaveBeenCalledTimes(2);
    const firstArg = prisma.weatherForecast.upsert.mock.calls[0]?.[0];
    expect(firstArg.where).toEqual({ cityId_date: { cityId: 1, date: inputs[0]!.date } });
    expect(firstArg.create).toMatchObject({ cityId: 1, date: inputs[0]!.date });
    expect(firstArg.update).toMatchObject({ date: inputs[0]!.date });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction.mock.calls[0]?.[0]).toHaveLength(2);
  });

  it('replaceForecasts is a no-op for an empty batch', async () => {
    await repo.replaceForecasts(1, []);

    expect(prisma.weatherForecast.upsert).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
