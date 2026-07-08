import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Provide a valid configuration so modules that validate env at import time
    // (logger, clients) load cleanly. No real database is touched: the
    // repository/service tests mock Prisma and the HTTP client entirely.
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      ENABLE_REFRESH_JOB: 'false',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/weather_test?schema=public',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/server.ts',
        'src/app.ts',
        'src/container.ts',
        'src/**/index.ts',
        'src/types/**',
        'src/database/prisma.ts',
      ],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 70,
        statements: 70,
      },
    },
  },
});
