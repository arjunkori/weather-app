import { createOpenMeteoClient } from './clients/open-meteo.client';
import { env } from './config/env';
import { createPrismaClient, type PrismaClient } from './database/prisma';
import { RefreshJob } from './jobs/refresh.job';
import { CityRepository } from './repositories/city.repository';
import { WeatherRepository } from './repositories/weather.repository';
import type { ICityRepository, IWeatherRepository } from './repositories/interfaces';
import { ForecastService } from './services/forecast.service';
import { WeatherService } from './services/weather.service';
import { systemClock } from './utils/clock';

/**
 * The application's composition root.
 *
 * All concrete dependencies are constructed and wired together here — nothing
 * else in the codebase calls `new` on an infrastructure class. This keeps the
 * rest of the app depending on interfaces (Dependency Inversion) and gives us a
 * single place to swap implementations (e.g. a fake weather client in tests).
 */
export interface AppContainer {
  prisma: PrismaClient;
  cityRepository: ICityRepository;
  weatherRepository: IWeatherRepository;
  weatherService: WeatherService;
  forecastService: ForecastService;
  refreshJob: RefreshJob;
}

export function createContainer(): AppContainer {
  const prisma = createPrismaClient();

  const cityRepository = new CityRepository(prisma);
  const weatherRepository = new WeatherRepository(prisma);
  const weatherApiClient = createOpenMeteoClient();

  const weatherService = new WeatherService({
    cityRepository,
    weatherRepository,
    weatherApiClient,
    clock: systemClock,
    config: {
      cacheTtlHours: env.WEATHER_CACHE_TTL_HOURS,
      forecastDays: env.FORECAST_DAYS,
    },
  });

  const forecastService = new ForecastService(weatherService);

  const refreshJob = new RefreshJob({
    weatherService,
    cronExpression: env.REFRESH_CRON,
    enabled: env.ENABLE_REFRESH_JOB,
  });

  return {
    prisma,
    cityRepository,
    weatherRepository,
    weatherService,
    forecastService,
    refreshJob,
  };
}
