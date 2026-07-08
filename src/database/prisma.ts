import { PrismaClient } from '@prisma/client';

import { env } from '../config/env';

/**
 * Factory for the PrismaClient. Kept as a factory (rather than a bare module
 * singleton) so tests and the DI container can control its lifecycle.
 *
 * Prisma query-level logging is wired to our log level only in development to
 * avoid noisy/expensive logging in production.
 */
export function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log:
      env.NODE_ENV === 'development'
        ? [
            { level: 'warn', emit: 'stdout' },
            { level: 'error', emit: 'stdout' },
          ]
        : [{ level: 'error', emit: 'stdout' }],
  });
}

export type { PrismaClient } from '@prisma/client';
