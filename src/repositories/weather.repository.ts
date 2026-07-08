import type { PrismaClient } from '@prisma/client';

import type {
  IWeatherRepository,
  WeatherForecast,
  WeatherForecastUpsertInput,
} from './interfaces';

/**
 * Prisma-backed implementation of {@link IWeatherRepository}.
 *
 * `replaceForecasts` upserts each day keyed on the `(cityId, date)` unique
 * constraint inside a single transaction, making refreshes atomic and
 * idempotent: re-running for the same days updates rows in place (refreshing
 * `updatedAt`) rather than accumulating duplicates.
 */
export class WeatherRepository implements IWeatherRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByCityId(cityId: number): Promise<WeatherForecast[]> {
    return this.prisma.weatherForecast.findMany({
      where: { cityId },
      orderBy: { date: 'asc' },
    });
  }

  async getLatestUpdatedAt(cityId: number): Promise<Date | null> {
    const latest = await this.prisma.weatherForecast.findFirst({
      where: { cityId },
      orderBy: { updatedAt: 'desc' },
      select: { updatedAt: true },
    });
    return latest?.updatedAt ?? null;
  }

  async replaceForecasts(
    cityId: number,
    forecasts: WeatherForecastUpsertInput[],
  ): Promise<void> {
    if (forecasts.length === 0) return;

    await this.prisma.$transaction(
      forecasts.map((forecast) =>
        this.prisma.weatherForecast.upsert({
          where: { cityId_date: { cityId, date: forecast.date } },
          create: { cityId, ...forecast },
          update: { ...forecast },
        }),
      ),
    );
  }
}
