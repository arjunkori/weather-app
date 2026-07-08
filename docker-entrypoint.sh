#!/bin/sh
set -e

# Apply any pending Prisma migrations before the app starts. This is safe to run
# on every boot: `migrate deploy` only applies migrations that have not yet been
# recorded in the database. The postgres service is guaranteed to be reachable
# because docker-compose gates the app on its healthcheck.
echo "[entrypoint] Applying database migrations..."
npx prisma migrate deploy

echo "[entrypoint] Starting GraphQL server..."
exec node dist/server.js
