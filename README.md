# Weather Activity Ranking Service

Tell it a city, and it tells you what you should actually *do* there over the
next week — ski, surf, wander around outside, or duck into a museum — ranked day
by day from the weather.

I built this as a backend take-home, but I tried to write it the way I'd want to
inherit it: clear layers, no clever tricks, and everything runnable with one
command. This README is me walking you through how it works and why I made the
calls I made.

```graphql
{
  forecast(city: "Zermatt") {
    date
    skiingScore
    surfingScore
    outdoorSightseeingScore
    indoorSightseeingScore
    rankings {
      activity
      score
    }
  }
}
```

---

## Run it

You don't need Node or a database installed. Just Docker:

```bash
docker compose up --build
```

Give it a moment to build, spin up Postgres, run the migration, and start the
server, then open **http://localhost:4000/**.

Try a query:

```bash
curl -s http://localhost:4000/ -H 'Content-Type: application/json' \
  -d '{"query":"{ forecast(city: \"Zermatt\") { date skiingScore surfingScore outdoorSightseeingScore indoorSightseeingScore rankings { activity score } } }"}'
```

When you're done:

```bash
docker compose down -v
```

> One thing I hit while building this: if you already run Postgres locally on
> `5432`, publishing the container's port to the host collides with it. Since the
> app only ever talks to Postgres over Compose's internal network, I stopped
> exposing it to the host — so `docker compose up` just works regardless of
> what's already running on your machine. If you *want* to poke at the database,
> there's a commented-out port mapping in `docker-compose.yml`, or you can
> `docker compose exec postgres psql -U postgres -d weather`.

### If you'd rather run it without Docker

You'll need Node 22 (there's an `.nvmrc`) and a Postgres you can reach:

```bash
npm install
cp .env.example .env          # tweak DATABASE_URL if you need to
npm run prisma:generate
npm run prisma:migrate
npm run dev                   # or: npm run build && npm start
```

---

## Test it

The tests run completely offline — I mocked Prisma and the HTTP client, so
there's **no database or network needed** to run them. That was a deliberate
goal: I wanted the suite to be fast and boring, the kind you actually run.

```bash
npm test            # 42 tests
npm run test:coverage
npm run typecheck
npm run lint
```

I focused the tests on the parts that would actually bite in production:

- **the scoring math** — every activity, the shared curve helpers, rounding, and
  the ranking/tie-break order;
- **the caching logic** — cache hit, stale refresh, incomplete-cache refresh, the
  exact TTL boundary, first-time geocode + persist, city-not-found, and the bulk
  refresh summary (with an injected clock so time is deterministic);
- **the repositories** — that the right Prisma calls go out, the dedupe key is
  respected, upserts are idempotent, and an empty batch is a no-op;
- **the Open-Meteo client** — response mapping, null coercion, and turning
  transport failures into a typed error.

---

## How I thought about it

### The shape

I kept the layers strict and pointing inward, so nothing leaks upward:

```
GraphQL (Apollo)        ← transport: schema, resolvers, validation, errors
      │
Services                ← ForecastService  →  WeatherService (owns caching)
      │
Scoring (pure)          ← deterministic, no I/O
      │
Repositories            ← the only place that knows Prisma exists
      │
Infrastructure          ← Prisma, Axios (Open-Meteo), cron
```

Everything above the data layer depends on an **interface**, not a concrete
class, and it's all wired together in one place (`src/container.ts`). That single
decision is what makes the whole thing testable without a live DB or network —
in the tests I just hand each service a fake. It's a little more upfront
ceremony, but it pays for itself the first time you write a test.

The scoring lives in its own pure module built from a couple of small building
blocks (a trapezoid curve and a linear falloff). No side effects, no dependencies
— just functions you can eyeball and unit-test to death.

### The bit the brief actually cared about: not hammering Open-Meteo

The rule was simple — don't call the weather API on every request — but the
*strategy* is where the thinking goes. I ended up with two refresh paths that
cover different failure modes:

**1. Lazy, on the request path.** When someone asks for a city:

```
normalize the name
      │
 do we know this city?
      │           └─ no  → geocode it. no match? → NOT_FOUND.
      │                    otherwise save it, fetch the forecast, store it, return.
      │
     yes
      │
 is the stored forecast younger than 6 hours AND complete (≥ 7 days)?
      │
     yes → serve straight from Postgres, no API call
      │
      no → refresh from Open-Meteo, store, return
```

**2. Proactive, on a schedule.** A `node-cron` job (every 6 hours by default)
walks every city we've ever stored and refreshes it in the background. This keeps
the cities people actually use warm, so most requests are cache hits, and it caps
how stale anything can get *regardless of traffic*.

A few details I cared about:

- Freshness is measured against an **injected clock**, not `Date.now()`, so I can
  test the 6-hour boundary exactly instead of hoping.
- The cron job **won't overlap itself**, refreshes cities one at a time, and
  **isolates failures** — one city failing doesn't kill the batch. It logs a
  `{ total, refreshed, failed }` summary.
- Every refresh is an **upsert keyed on (city, date)**, so re-running is
  idempotent — you can't end up with duplicate days.

I actually watched this work end to end: two requests inside the TTL served from
Postgres with zero outbound calls, and a request after the window triggered
exactly one refresh. That's the behaviour I was after.

### Scoring — honest about the guesses

Each activity gets a 0–10 score for a day, rounded to one decimal, and then I
sort them to build the rankings (ties break in a fixed order so results are
stable).

- **Skiing** leans on snow first (fresh snowfall, with partial credit for a
  cold base), then a comfortable-cold temperature band, with strong wind as a
  multiplier that closes lifts.
- **Surfing** — here's my biggest honest caveat: Open-Meteo's standard forecast
  has no wave height (that's a separate Marine API), so I use **wind as a proxy
  for wave energy**. Some wind builds rideable surf; too much blows it out.
  Heavy rain and thunderstorms drag it down.
- **Outdoor sightseeing** is a comfort score — pleasant temperature matters most,
  then dryness, then calm — nudged down for fog/snow/storms.
- **Indoor sightseeing** is deliberately the exact inverse of outdoor comfort, so
  the two always sum to 10. On a gorgeous day, "go to a museum" ranks last —
  which is the point.

I picked the weights and thresholds using judgement, not meteorology. What I care
about more is that they're all in one place and trivial to tune later.

### Things I decided on purpose

- **Store clean aggregates, not raw API blobs.** Keeps the schema queryable and
  the scoring layer simple. Trade-off: if I later need a field I didn't store, I
  refetch — fine for a fixed set of activities.
- **Validate at both edges with Zod** — environment variables fail fast at
  startup, and I never trust the shape of what Open-Meteo sends back. Bad
  external data becomes a typed error, not a mystery crash.
- **Migrations apply on container start**, so `docker compose up` is genuinely
  zero-setup and safe to re-run.
- **Strict TypeScript** (including `noUncheckedIndexedAccess`) and structured
  logging (pino — pretty in dev, JSON in prod, silent in tests).
- **Graceful shutdown** — on `SIGTERM`/`SIGINT` it stops the cron job, drains the
  server, and disconnects from the database.

### What I'd do next with more time

- Swap the wind-proxy for the real **Marine API** wave data for surfing.
- Add a small **rate-limit / backoff** around Open-Meteo for spikes.
- Expose the scoring weights as **config** so they can be tuned without a deploy.
- Add a couple of **integration tests** against a throwaway Postgres (Testcontainers).

---

## The GraphQL API

```graphql
enum Activity {
  SKIING
  SURFING
  OUTDOOR_SIGHTSEEING
  INDOOR_SIGHTSEEING
}

type ActivityRanking {
  activity: Activity!
  score: Float!
}

type Forecast {
  date: String! # YYYY-MM-DD
  skiingScore: Float!
  surfingScore: Float!
  outdoorSightseeingScore: Float!
  indoorSightseeingScore: Float!
  rankings: [ActivityRanking!]! # best first
}

type Query {
  health: String!
  forecast(city: String!): [Forecast!]!
}
```

A trimmed response looks like this:

```json
{
  "data": {
    "forecast": [
      {
        "date": "2026-07-06",
        "skiingScore": 0,
        "surfingScore": 6.7,
        "outdoorSightseeingScore": 10,
        "indoorSightseeingScore": 0,
        "rankings": [
          { "activity": "OUTDOOR_SIGHTSEEING", "score": 10 },
          { "activity": "SURFING", "score": 6.7 },
          { "activity": "SKIING", "score": 0 },
          { "activity": "INDOOR_SIGHTSEEING", "score": 0 }
        ]
      }
    ]
  }
}
```

Errors come back with a stable `code` in `extensions` so a client can branch on
them: `NOT_FOUND` (no such city), `BAD_USER_INPUT` (empty/invalid city),
`EXTERNAL_SERVICE_ERROR` (Open-Meteo trouble), `INTERNAL_SERVER_ERROR`
(everything else — masked in production).

---

## The data model

Two tables, kept normalized (`prisma/schema.prisma`):

- **`cities`** — the deduplicated list of places we track. The dedupe key is a
  `normalizedName` (lower-cased, trimmed), so "Paris", " paris " and "PARIS" all
  land on one row. Stores the canonical name, coordinates, and geocoder metadata.
- **`weather_forecasts`** — one row per city per day, with a unique constraint on
  `(cityId, date)` that makes refreshes idempotent. `updatedAt` is the freshness
  signal the cache reads.

---

## Configuration

Everything's driven by environment variables, validated once at startup — see
`.env.example` for the annotated list. The ones worth knowing:

| Variable                  | Default        | What it does                          |
| ------------------------- | -------------- | ------------------------------------- |
| `DATABASE_URL`            | —              | Postgres connection (**required**)    |
| `WEATHER_CACHE_TTL_HOURS` | `6`            | How long cached weather stays fresh   |
| `REFRESH_CRON`            | `0 */6 * * *`  | Background refresh schedule           |
| `ENABLE_REFRESH_JOB`      | `true`         | Turn the cron job on/off              |
| `FORECAST_DAYS`           | `7`            | Days to fetch/return (≤ 16)           |
| `PORT`                    | `4000`         | Server port                           |
| `LOG_LEVEL`               | `info`         | pino log level                        |

---

## Project layout

```
src/
  clients/        Open-Meteo client (with Zod validation of responses)
  config/         env loading + validation
  database/       Prisma client factory
  graphql/        schema, resolvers, context, arg validation
  jobs/           the cron refresh job
  middleware/     GraphQL error formatting
  repositories/   interfaces + Prisma implementations
  scoring/        pure scoring functions + ranking
  services/       WeatherService (caching) + ForecastService
  types/          domain types
  utils/          logger, errors, clock, date, name normalization
  container.ts    where everything gets wired together
  server.ts       entrypoint + graceful shutdown
prisma/           schema + migration (applied on startup)
tests/            the offline test suite
```
