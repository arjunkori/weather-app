import type { PrismaClient } from '@prisma/client';

import type { City, ICityRepository, UpsertCityInput } from './interfaces';

/**
 * Prisma-backed implementation of {@link ICityRepository}.
 *
 * Deduplication is delegated to the database via the unique `normalizedName`
 * constraint combined with `upsert`, so concurrent requests for the same new
 * city cannot create duplicate rows.
 */
export class CityRepository implements ICityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByNormalizedName(normalizedName: string): Promise<City | null> {
    return this.prisma.city.findUnique({ where: { normalizedName } });
  }

  upsert(input: UpsertCityInput): Promise<City> {
    const mutableFields = {
      name: input.name,
      latitude: input.latitude,
      longitude: input.longitude,
      country: input.country ?? null,
      countryCode: input.countryCode ?? null,
      admin1: input.admin1 ?? null,
      timezone: input.timezone ?? null,
    };

    return this.prisma.city.upsert({
      where: { normalizedName: input.normalizedName },
      create: { normalizedName: input.normalizedName, ...mutableFields },
      update: mutableFields,
    });
  }

  findAll(): Promise<City[]> {
    return this.prisma.city.findMany({ orderBy: { id: 'asc' } });
  }
}
