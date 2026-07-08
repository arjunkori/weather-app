import type { Logger } from 'pino';

import type { AppContainer } from '../container';
import { logger } from '../utils/logger';

/**
 * Per-request GraphQL context. The resolvers reach their dependencies through
 * the injected container rather than importing singletons directly, which keeps
 * them testable and free of hidden coupling.
 */
export interface GraphQLContext {
  container: AppContainer;
  logger: Logger;
}

export function buildContext(container: AppContainer): () => Promise<GraphQLContext> {
  return async () => ({
    container,
    logger,
  });
}
