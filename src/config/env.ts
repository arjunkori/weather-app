import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

// Load variables from a local .env file when present. In containerised /
// production environments the variables are injected directly and this is a
// no-op.
loadDotenv();

/**
 * Coerce common string representations of booleans into an actual boolean.
 * `z.coerce.boolean()` treats any non-empty string as `true`, which is a
 * footgun for env vars like "false", so we parse explicitly.
 */
const booleanFromString = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),

  DATABASE_URL: z.string().url({ message: 'DATABASE_URL must be a valid connection string' }),

  WEATHER_CACHE_TTL_HOURS: z.coerce.number().positive().default(6),
  REFRESH_CRON: z.string().min(1).default('0 */6 * * *'),
  ENABLE_REFRESH_JOB: booleanFromString.default('true'),
  FORECAST_DAYS: z.coerce.number().int().min(1).max(16).default(7),

  OPEN_METEO_GEOCODING_URL: z
    .string()
    .url()
    .default('https://geocoding-api.open-meteo.com/v1/search'),
  OPEN_METEO_FORECAST_URL: z.string().url().default('https://api.open-meteo.com/v1/forecast'),
  OPEN_METEO_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
});

export type Env = z.infer<typeof EnvSchema>;

/**
 * Parse and validate process environment exactly once at module load. Failing
 * fast here means the process never starts in a misconfigured state.
 */
function loadEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    // Use console here deliberately: the logger depends on validated env.
    // eslint-disable-next-line no-console
    console.error(`❌ Invalid environment configuration:\n${issues}`);
    throw new Error('Invalid environment configuration');
  }

  return parsed.data;
}

export const env: Env = loadEnv();
