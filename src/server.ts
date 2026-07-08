import { startStandaloneServer } from '@apollo/server/standalone';

import { createApolloServer } from './app';
import { env } from './config/env';
import { createContainer } from './container';
import { buildContext } from './graphql/context';
import { logger } from './utils/logger';

/**
 * Process entrypoint: wire the container, verify the database connection, start
 * the GraphQL server and the background refresh job, and install graceful
 * shutdown handlers.
 */
async function main(): Promise<void> {
  const container = createContainer();

  // Fail fast if the database is unreachable rather than surfacing errors on the
  // first query.
  await container.prisma.$connect();
  logger.info('Connected to PostgreSQL');

  const server = createApolloServer();
  const { url } = await startStandaloneServer(server, {
    listen: { port: env.PORT },
    context: buildContext(container),
  });
  logger.info({ url, env: env.NODE_ENV }, 'GraphQL server ready');

  container.refreshJob.start();

  let shuttingDown = false;
  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Received shutdown signal, cleaning up');
    try {
      container.refreshJob.stop();
      await server.stop();
      await container.prisma.$disconnect();
      logger.info('Shutdown complete');
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, 'Error during shutdown');
      process.exit(1);
    }
  };

  process.on('SIGTERM', (signal) => void shutdown(signal));
  process.on('SIGINT', (signal) => void shutdown(signal));
}

main().catch((error) => {
  logger.fatal({ err: error }, 'Fatal error during startup');
  process.exit(1);
});
