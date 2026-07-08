import type { RankedForecastDay } from '../types/weather';

import type { GraphQLContext } from './context';
import { parseForecastArgs } from './validation';

/**
 * GraphQL resolvers. These are intentionally thin: they validate input and
 * delegate to the service layer, keeping all business logic out of the
 * transport layer.
 */
export const resolvers = {
  Query: {
    health: (): string => 'ok',

    forecast: async (
      _parent: unknown,
      args: unknown,
      context: GraphQLContext,
    ): Promise<RankedForecastDay[]> => {
      const { city } = parseForecastArgs(args);
      context.logger.info({ city }, 'Resolving forecast query');
      return context.container.forecastService.getRankedForecast(city);
    },
  },
};
