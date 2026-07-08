import pino, { type Logger } from 'pino';

import { env } from '../config/env';

/**
 * Application-wide structured logger.
 *
 * - In development we pretty-print for readability.
 * - In production we emit newline-delimited JSON so logs can be ingested by
 *   log aggregators (Datadog, Loki, CloudWatch, ...).
 */
export const logger: Logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'weather-activity-ranking-service' },
  ...(env.NODE_ENV === 'development'
    ? {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname,service',
          },
        },
      }
    : {}),
});

/**
 * Create a child logger scoped to a component/module so log lines are easy to
 * filter by their `component` field.
 */
export function createLogger(component: string): Logger {
  return logger.child({ component });
}
