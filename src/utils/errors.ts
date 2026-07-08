/**
 * Machine-readable error codes surfaced to GraphQL clients via
 * `error.extensions.code`.
 */
export const ErrorCode = {
  BAD_USER_INPUT: 'BAD_USER_INPUT',
  NOT_FOUND: 'NOT_FOUND',
  EXTERNAL_SERVICE_ERROR: 'EXTERNAL_SERVICE_ERROR',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Base class for all errors we raise deliberately ("operational" errors).
 * Anything that is NOT an `AppError` is treated as an unexpected programming
 * error and its message is hidden from clients in production.
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly isOperational: boolean;
  public readonly details?: unknown;

  constructor(message: string, code: ErrorCode, options?: { details?: unknown }) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.isOperational = true;
    this.details = options?.details;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

/** The requested resource (e.g. a city) could not be found. */
export class NotFoundError extends AppError {
  constructor(message: string, options?: { details?: unknown }) {
    super(message, ErrorCode.NOT_FOUND, options);
  }
}

/** User-provided input failed validation. */
export class ValidationError extends AppError {
  constructor(message: string, options?: { details?: unknown }) {
    super(message, ErrorCode.BAD_USER_INPUT, options);
  }
}

/** A downstream/third-party service (Open-Meteo) failed or misbehaved. */
export class ExternalServiceError extends AppError {
  constructor(message: string, options?: { details?: unknown }) {
    super(message, ErrorCode.EXTERNAL_SERVICE_ERROR, options);
  }
}
