import { describe, expect, it } from 'vitest';

import { normalizeCityName } from '../../src/utils/city';
import { formatDateOnly, hoursBetween, toUtcDateOnly } from '../../src/utils/date';

describe('normalizeCityName', () => {
  it('lower-cases, trims and collapses internal whitespace', () => {
    expect(normalizeCityName('  Paris ')).toBe('paris');
    expect(normalizeCityName('NEW   YORK')).toBe('new york');
    expect(normalizeCityName('São Paulo')).toBe('são paulo');
  });
});

describe('date helpers', () => {
  it('round-trips an ISO date through UTC midnight', () => {
    const date = toUtcDateOnly('2026-07-05');
    expect(date.toISOString()).toBe('2026-07-05T00:00:00.000Z');
    expect(formatDateOnly(date)).toBe('2026-07-05');
  });

  it('hoursBetween computes the elapsed hours', () => {
    const from = new Date('2026-07-05T00:00:00Z');
    const to = new Date('2026-07-05T06:30:00Z');
    expect(hoursBetween(from, to)).toBeCloseTo(6.5, 5);
  });
});
