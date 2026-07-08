import { unwrapResolverError } from '@apollo/server/errors';
import type { GraphQLFormattedError } from 'graphql';

import { env } from '../config/env';
import { AppError, ErrorCode } from '../utils/errors';
import { logger } from '../utils/logger';

/**
 * Central Apollo error formatter.
 *
 *  - Known operational errors (`AppError`) are surfaced with a stable
 *    `extensions.code` and a safe, user-facing message.
 *  - GraphQL-level validation/parse errors are passed through unchanged.
 *  - Anything else is treated as an unexpected bug: it is logged with full
 *    detail server-side, and in production the client only sees a generic
 *    message (never a stack trace or internal detail).
 */
export function formatError(
  formattedError: GraphQLFormattedError,
  error: unknown,
): GraphQLFormattedError {
  const originalError = unwrapResolverError(error);

  if (originalError instanceof AppError) {
    return {
      message: originalError.message,
      extensions: {
        code: originalError.code,
        ...(originalError.details !== undefined ? { details: originalError.details } : {}),
      },
    };
  }

  // Errors raised by GraphQL itself (bad query syntax, unknown field, invalid
  // variables) already carry a meaningful code — leave them intact.
  const code = formattedError.extensions?.['code'];
  if (typeof code === 'string' && code !== ErrorCode.INTERNAL_SERVER_ERROR) {
    return formattedError;
  }

  logger.error({ err: originalError }, 'Unhandled GraphQL error');

  if (env.NODE_ENV === 'production') {
    return {
      message: 'Internal server error',
      extensions: { code: ErrorCode.INTERNAL_SERVER_ERROR },
    };
  }

  return formattedError;
}
