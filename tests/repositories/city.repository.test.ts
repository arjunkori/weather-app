import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CityRepository } from '../../src/repositories/city.repository';
import { makeCity } from '../helpers/factories';

describe('CityRepository', () => {
  let prisma: {
    city: {
      findUnique: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
  };
  let repo: CityRepository;

  beforeEach(() => {
    prisma = {
      city: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
        findMany: vi.fn(),
      },
    };
    repo = new CityRepository(prisma as never);
  });

  it('findByNormalizedName queries by the unique normalizedName', async () => {
    const city = makeCity();
    prisma.city.findUnique.mockResolvedValue(city);

    const result = await repo.findByNormalizedName('paris');

    expect(prisma.city.findUnique).toHaveBeenCalledWith({ where: { normalizedName: 'paris' } });
    expect(result).toBe(city);
  });

  it('upsert defaults missing optional fields to null and never mutates the dedupe key', async () => {
    prisma.city.upsert.mockResolvedValue(makeCity());

    await repo.upsert({ normalizedName: 'paris', name: 'Paris', latitude: 1, longitude: 2 });

    const arg = prisma.city.upsert.mock.calls[0]?.[0];
    expect(arg.where).toEqual({ normalizedName: 'paris' });
    expect(arg.create).toMatchObject({
      normalizedName: 'paris',
      name: 'Paris',
      latitude: 1,
      longitude: 2,
      country: null,
      countryCode: null,
      admin1: null,
      timezone: null,
    });
    // normalizedName must not appear in the update payload.
    expect(arg.update).not.toHaveProperty('normalizedName');
    expect(arg.update).toMatchObject({ name: 'Paris', country: null });
  });

  it('findAll returns cities ordered by id ascending', async () => {
    prisma.city.findMany.mockResolvedValue([]);

    await repo.findAll();

    expect(prisma.city.findMany).toHaveBeenCalledWith({ orderBy: { id: 'asc' } });
  });
});
