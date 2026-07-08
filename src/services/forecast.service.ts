import { rankActivities, scoreWeatherDay } from '../scoring';
import type { RankedForecastDay } from '../types/weather';

import type { WeatherService } from './weather.service';

/**
 * Application service that turns cached weather data into ranked activity
 * forecasts. It orchestrates the (data-owning) WeatherService and the (pure)
 * scoring engine, and is the single entry point used by the GraphQL layer.
 */
export class ForecastService {
  constructor(private readonly weatherService: WeatherService) {}

  /**
   * Return a ranked 7-day (configurable) forecast for the given city.
   */
  async getRankedForecast(cityName: string): Promise<RankedForecastDay[]> {
    const { days } = await this.weatherService.getForecast(cityName);

    return days.map((day) => {
      const scores = scoreWeatherDay(day);
      return {
        date: day.date,
        skiingScore: scores.skiingScore,
        surfingScore: scores.surfingScore,
        outdoorSightseeingScore: scores.outdoorSightseeingScore,
        indoorSightseeingScore: scores.indoorSightseeingScore,
        rankings: rankActivities(scores),
      };
    });
  }
}
