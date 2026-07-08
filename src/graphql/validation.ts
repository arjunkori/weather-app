import { z } from 'zod';

import { ValidationError } from '../utils/errors';

const forecastArgsSchema = z.object({
  city: z
    .string({ required_error: 'city is required' })
    .trim()
    .min(1, 'city must not be empty')
    .max(120, 'city must be at most 120 characters'),
});

export type ForecastArgs = z.infer<typeof forecastArgsSchema>;

/**
 * Validate and normalise the arguments to the `forecast` query. Zod failures are
 * translated into an `AppError` so they surface as `BAD_USER_INPUT` rather than
 * a raw GraphQL error.
 */
export function parseForecastArgs(args: unknown): ForecastArgs {
  const result = forecastArgsSchema.safeParse(args);
  if (!result.success) {
    throw new ValidationError('Invalid arguments for `forecast`', {
      details: result.error.flatten().fieldErrors,
    });
  }
  return result.data;
}
