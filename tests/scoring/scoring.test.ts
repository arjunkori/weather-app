import { describe, expect, it } from 'vitest';

import {
  rankActivities,
  scoreIndoorSightseeing,
  scoreOutdoorSightseeing,
  scoreSkiing,
  scoreSurfing,
  scoreWeatherDay,
} from '../../src/scoring';
import { clamp, linearFalloff, trapezoid } from '../../src/scoring/helpers';
import { Activity } from '../../src/types/activity';
import { makeWeatherDay } from '../helpers/factories';

describe('scoring helpers', () => {
  it('clamp constrains to range', () => {
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it('trapezoid returns 0 outside, 1 in the ideal band, ramps on shoulders', () => {
    expect(trapezoid(0, 5, 18, 25, 35)).toBe(0);
    expect(trapezoid(40, 5, 18, 25, 35)).toBe(0);
    expect(trapezoid(21, 5, 18, 25, 35)).toBe(1);
    expect(trapezoid(11.5, 5, 18, 25, 35)).toBeCloseTo(0.5, 5); // midpoint of 5..18
    expect(trapezoid(30, 5, 18, 25, 35)).toBeCloseTo(0.5, 5); // midpoint of 25..35
  });

  it('linearFalloff decreases from 1 to 0', () => {
    expect(linearFalloff(0, 0, 10)).toBe(1);
    expect(linearFalloff(10, 0, 10)).toBe(0);
    expect(linearFalloff(5, 0, 10)).toBeCloseTo(0.5, 5);
  });
});

describe('skiing score', () => {
  it('is maximal for fresh snow, cold temperature and light wind', () => {
    const day = makeWeatherDay({
      snowfallSum: 12,
      temperatureMax: -5,
      windSpeedMax: 10,
      weatherCode: 73,
    });
    expect(scoreSkiing(day)).toBeCloseTo(10, 5);
  });

  it('is zero on a warm, snowless day', () => {
    const day = makeWeatherDay({ snowfallSum: 0, temperatureMax: 28, windSpeedMax: 10 });
    expect(scoreSkiing(day)).toBe(0);
  });

  it('penalises very high wind (lift closures)', () => {
    const calm = makeWeatherDay({ snowfallSum: 12, temperatureMax: -5, windSpeedMax: 10 });
    const stormy = makeWeatherDay({ snowfallSum: 12, temperatureMax: -5, windSpeedMax: 70 });
    expect(scoreSkiing(stormy)).toBeLessThan(scoreSkiing(calm));
    expect(scoreSkiing(stormy)).toBe(0);
  });

  it('grants partial credit from an assumed base when it is freezing but no fresh snow falls', () => {
    const day = makeWeatherDay({ snowfallSum: 0, temperatureMax: -3, windSpeedMax: 5 });
    expect(scoreSkiing(day)).toBeGreaterThan(0);
  });
});

describe('surfing score', () => {
  it('is maximal for moderate wind, no rain and clear skies', () => {
    const day = makeWeatherDay({ windSpeedMax: 22, precipitationSum: 0, weatherCode: 0 });
    expect(scoreSurfing(day)).toBeCloseTo(10, 5);
  });

  it('is zero when there is almost no wind (no waves)', () => {
    const day = makeWeatherDay({ windSpeedMax: 2, precipitationSum: 0, weatherCode: 0 });
    expect(scoreSurfing(day)).toBe(0);
  });

  it('is heavily reduced during a thunderstorm', () => {
    const clear = makeWeatherDay({ windSpeedMax: 22, precipitationSum: 0, weatherCode: 0 });
    const storm = makeWeatherDay({ windSpeedMax: 22, precipitationSum: 0, weatherCode: 95 });
    expect(scoreSurfing(storm)).toBeLessThan(scoreSurfing(clear));
    expect(scoreSurfing(storm)).toBeCloseTo(1.5, 5);
  });
});

describe('outdoor sightseeing score', () => {
  it('is maximal on a mild, dry, calm day', () => {
    const day = makeWeatherDay({
      temperatureMax: 21,
      precipitationSum: 0,
      windSpeedMax: 5,
      weatherCode: 0,
    });
    expect(scoreOutdoorSightseeing(day)).toBeCloseTo(10, 5);
  });

  it('drops sharply in cold, wet, windy weather', () => {
    const day = makeWeatherDay({
      temperatureMax: 3,
      precipitationSum: 20,
      windSpeedMax: 30,
      weatherCode: 61,
    });
    expect(scoreOutdoorSightseeing(day)).toBeLessThan(2);
  });
});

describe('indoor sightseeing score', () => {
  it('is the exact inverse of outdoor comfort (they sum to 10)', () => {
    const days = [
      makeWeatherDay({ temperatureMax: 21, precipitationSum: 0, windSpeedMax: 5, weatherCode: 0 }),
      makeWeatherDay({ temperatureMax: 3, precipitationSum: 20, windSpeedMax: 30, weatherCode: 61 }),
      makeWeatherDay({ temperatureMax: 14, precipitationSum: 4, windSpeedMax: 18, weatherCode: 3 }),
    ];
    for (const day of days) {
      const sum = scoreOutdoorSightseeing(day) + scoreIndoorSightseeing(day);
      expect(sum).toBeCloseTo(10, 5);
    }
  });

  it('is high when the weather is bad for being outside', () => {
    const day = makeWeatherDay({
      temperatureMax: 2,
      precipitationSum: 25,
      windSpeedMax: 35,
      weatherCode: 65,
    });
    expect(scoreIndoorSightseeing(day)).toBeGreaterThan(8);
  });
});

describe('scoreWeatherDay + rankActivities', () => {
  it('rounds all scores to one decimal place', () => {
    const scores = scoreWeatherDay(makeWeatherDay());
    for (const value of Object.values(scores)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(Math.round(value * 10) / 10).toBe(value);
    }
  });

  it('ranks a perfect sightseeing day with outdoor first and indoor last', () => {
    const scores = scoreWeatherDay(
      makeWeatherDay({
        temperatureMax: 22,
        precipitationSum: 0,
        windSpeedMax: 5,
        snowfallSum: 0,
        weatherCode: 0,
      }),
    );
    const ranking = rankActivities(scores);

    expect(ranking).toHaveLength(4);
    expect(ranking[0]?.activity).toBe(Activity.OUTDOOR_SIGHTSEEING);
    expect(ranking[ranking.length - 1]?.activity).toBe(Activity.INDOOR_SIGHTSEEING);
    // Sorted descending by score.
    for (let i = 1; i < ranking.length; i += 1) {
      expect(ranking[i - 1]!.score).toBeGreaterThanOrEqual(ranking[i]!.score);
    }
  });

  it('breaks ties deterministically by canonical activity order', () => {
    // A brutal day: hot (36°C), snowless, gale-force wind and heavy rain drives
    // skiing, surfing AND outdoor all to 0 (indoor is 10). Only the tie-break
    // order should decide the positions of the three zero-scored activities.
    const scores = scoreWeatherDay(
      makeWeatherDay({
        temperatureMax: 36,
        snowfallSum: 0,
        windSpeedMax: 60,
        precipitationSum: 15,
        weatherCode: 0,
      }),
    );
    const ranking = rankActivities(scores);
    const zeroActivities = ranking.filter((r) => r.score === 0).map((r) => r.activity);
    // Canonical order is SKIING, SURFING, OUTDOOR_SIGHTSEEING.
    expect(zeroActivities).toEqual([
      Activity.SKIING,
      Activity.SURFING,
      Activity.OUTDOOR_SIGHTSEEING,
    ]);
  });
});
