# RyokouGo

[![CI](https://github.com/OWNER/REPO/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/REPO/actions/workflows/ci.yml)

RyokouGo plans multi-day trips to Tokyo and Kyoto. You choose the days, interests, pace and must-see places, and it builds a day-by-day itinerary that respects opening hours, travel time and your daily limits. You can then drag stops around, lock the ones you like and ask it to re-optimize the rest.

Live demo: link to be added

![Demo](docs/demo.gif)

(docs/demo.gif is a screen recording that still has to be added.)

## What it does

1. Pick a destination, number of days (1 to 5), the weekday the trip starts, and the hours you want to be out each day.
2. Choose interests, a pace (relaxed, normal or packed) and an optional budget per day in yen.
3. Optionally pick up to 10 must-see places from a searchable list. Or write a sentence about the trip and press "Fill form", which fills in the fields for you to check.
4. Press "Plan trip". The planner returns one column per day with arrival and departure times, travel minutes between stops and a list of places it could not fit, with the reason.
5. Drag stops within a day or to another day, or lock a stop. Times shown on the board are marked as out of date until you press "Re-optimize", because the app never shows times it has not computed.
6. Re-optimize keeps your locked stops where they are and replans the rest.
7. Save the trip. Saved trips are listed on the device and can be opened again from the server for 90 days.

## How the solver works

The solver is a plain function in `backend/src/solver`. The same request, places and travel times always give the same itinerary.

**Scoring.** Every place has a score. It starts with a popularity value from 1 to 5, estimated from OpenStreetMap tags (a Wikidata or Wikipedia link, a UNESCO World Heritage tag, a tourism tag). A place in a category you asked for gets 3 more points. A must-see place gets 100 more, so it ranks above everything else. These numbers are guesses and are listed in `backend/src/solver/constants.ts`. Before planning, only the 50 best candidates are kept, plus all must-see and locked places.

**Hard rules.** A day is only accepted if all of these hold:

- Each visit fits inside an opening period of that weekday. If you arrive early, the planner waits for opening. The visit has to be finished by closing time.
- The day finishes before your end time.
- The number of stops is within the pace limit (4, 6 or 8 per day).
- The estimated entrance costs of the day stay within your budget, if you set one.
- Locked stops stay on their day and keep their order.

One function checks these rules, and every other part of the solver asks it before changing a day. A separate validator, which does not share that code, checks the finished itinerary again. The API never returns a plan that fails the validator.

**Greedy insertion.** Locked stops are placed first. Then must-see places are placed one by one at the position where they add the least time. After that the planner repeatedly adds the place with the best score per added minute, trying every day and every position, until nothing else fits.

**2-opt.** For each day, the planner tries reversing parts of the route. It keeps a reversal when the day still follows all rules and the total travel time gets shorter. Locked stops are never swapped with each other. Shorter routes can free up time, so the planner runs the insertion step once more at the end.

## Architecture

```mermaid
flowchart LR
  Browser["Browser<br/>React, MapLibre"] -->|JSON over HTTP| API["API<br/>Fastify, with the solver inside"]
  Browser -->|map tiles| Tiles["OpenFreeMap tiles"]
  API --> DB[("Postgres<br/>places, saved trips")]
  API --> Cache["Travel time cache<br/>in-memory LRU, optional Redis"]
  API -->|walking times, optional key| ORS["OpenRouteService"]
  API -.->|optional| LLM["Gemini or Groq<br/>prompt parser"]
```

Repository layout:

```
shared/     Zod schemas and the types made from them. Used by backend and frontend.
backend/
  src/
    solver/   scoring, scheduling, insertion, 2-opt, validation
    places/   OpenStreetMap data: fetching, tag reading, opening hours, defaults
    travel/   travel time estimate and the OpenRouteService client
    cache/    LRU cache and the optional Redis layer
    db/       queries and SQL migrations
    parse/    prompt parser: regex matching and the Gemini and Groq providers
    routes/   one file per group of API routes
    lambda.ts, ssm.ts   AWS Lambda entry point and secrets loading
  bench/    benchmark and load test
frontend/
  src/
    components/   sidebar, board, map, saved trips
    lib/          board state, form state, time helpers, saved trips storage
.github/workflows/   ci.yml (tests) and deploy.yml (manual deploy)
```

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| Language | TypeScript 6 | One language everywhere, shared types |
| Validation | Zod 4 | One schema checks requests, responses, saved data and model output |
| Frontend | React 19, Vite 7, Tailwind CSS 4 | Small setup, fast dev server |
| Map | MapLibre GL JS 6 with OpenFreeMap tiles | Open source, no API key |
| Drag and drop | dnd-kit | Keyboard support for dragging stops |
| API | Fastify 5 | Schema-friendly, simple to test with inject |
| Database | Postgres (Neon when deployed) | Places and saved trips |
| Cache | In-memory LRU, optional Redis | Travel times are expensive to fetch |
| Travel times | Distance estimate, or OpenRouteService walking times | Works without a key, better with one |
| Optional parser | Gemini or Groq over plain fetch | Turns a sentence into form values |
| Tests | Vitest | Same runner for all packages |
| Hosting | S3, CloudFront, Lambda, SSM, GitHub Actions | Low cost, nothing runs when idle |

## Benchmark

The benchmark compares three ways of planning the same trips: random placement, a nearest-neighbour planner, and the RyokouGo planner. All three use the same places, the same travel times and the same rule checks. It ran on 18 cases (Tokyo and Kyoto, 1 to 3 days, 10, 25 and 50 candidate places). The table is copied from `backend/bench/results.md`, dated 2026-12-15.

Machine: Intel Core i5-10300H (8 logical cores), 15.8 GB memory, Windows 10.0.26300, Node v22.14.0.

| Method | Score | Travel (min) | Stops | Travel per stop (min) | Runtime (ms) | Invalid outputs |
|---|---|---|---|---|---|---|
| random | 70.4 | 275.6 | 9.9 | 27.80 | 0.42 | 0 of 360 |
| nearest neighbour | 69.0 | 118.6 | 9.7 | 12.27 | 0.38 | 0 of 18 |
| RyokouGo | 76.1 | 138.1 | 10.6 | 13.01 | 2.43 | 0 of 18 |

Against nearest neighbour, RyokouGo scored higher in 11 cases, equal in 6 and lower in 1 of 18. The lower case is Kyoto, 3 days, 25 places (123.0 against 130.0). The score counts popularity and interest bonuses of the visited places, not travel. RyokouGo fits more stops into the same days, so its total travel is higher than nearest neighbour's, while its travel per stop is similar.

These numbers come from estimated travel times (not OpenRouteService), so runs can be repeated. They were measured on one development laptop, not on a server. The full table of all cases is in `backend/bench/results.md`. Re-run it with `make bench`.

## API overview

| Method and path | What it does | Limit per minute per IP |
|---|---|---|
| GET /health | Returns `{"status":"ok"}` | 60 |
| GET /destinations | Destinations with place counts per category | 60 |
| GET /places?destination=kyoto | Places of a destination, optional `category` filter | 60 |
| POST /solve | Plans a trip from a trip request. Returns the itinerary and the travel time source | 20 |
| POST /reoptimize | Plans again with the current itinerary and the stops to keep fixed | 20 |
| POST /itineraries | Saves an itinerary that passes the validator. Returns its id | 20 |
| GET /itineraries/:id | Loads a saved itinerary | 60 |
| POST /parse-prompt | Turns up to 500 characters of text into suggested form values and says which parser did it | 5 |

Errors always have the form `{"error": {"code", "message"}}`, with a list of `issues` for requests that failed validation. The limits are kept in memory, so with several server instances (for example on Lambda) they are approximate.

## Running locally

Prerequisites: Node.js 20 or newer, npm, Docker (for Postgres and Redis) and make.

```
cp .env.example .env
make install
make data
make dev
```

Open a second terminal for the frontend:

```
make dev-web
```

The app is then at http://localhost:5173 and the API at http://localhost:3000. Edit `.env` first: set the Postgres user and password, and use the same values in `DATABASE_URL`.

`make data` starts the containers, applies the migrations and loads the places. The first run downloads data from the Overpass API and waits between destinations, so it is not instant. The raw responses are saved in `backend/.cache`, which is not committed, and later runs reuse them.

Other commands: `make build`, `make lint`, `make test`, `make format`, `make bench`, `make db-down`, `make lambda-build`, `make docker-build`.

Environment variables (see `.env.example`):

| Name | Needed | Used for |
|---|---|---|
| DATABASE_URL | yes | Postgres connection string |
| POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, POSTGRES_PORT, REDIS_PORT | for docker compose | Creating the local containers |
| REDIS_URL | no | Redis for the travel cache. Without it only the in-memory cache is used |
| OPENROUTESERVICE_API_KEY | no | Walking times from OpenRouteService. Without it, times are estimated |
| FRONTEND_ORIGIN | no | The one website allowed to call the API from a browser |
| PORT, HOST | no | Where the API listens |
| RATE_LIMIT_MAX | no | Replaces the request limits, for load testing only |
| TRUST_PROXY | no | Read the client IP from X-Forwarded-For. Only behind a proxy you control |
| DB_POOL_MAX | no | Most database connections |
| LLM_PROVIDERS, GEMINI_API_KEY, GEMINI_MODEL, GROQ_API_KEY, GROQ_MODEL, LLM_DAILY_CAP | no | The optional prompt parser. Without them it uses simple text matching |
| SSM_PREFIX | no | Lambda only. Loads secrets from AWS SSM Parameter Store |
| VITE_API_URL, VITE_MAP_STYLE_URL | no | Frontend: API address and map style (in `frontend/.env`) |

## Testing

```
make test
```

This builds the shared package first and then runs Vitest in all three packages. At the last run (2026-12-15) it ran 33 tests in `shared`, 310 in `backend` and 83 in `frontend`, and they all passed. No test uses the network, a database or Redis. External services are replaced with small fakes that are labelled as fakes in the test files.

What the tests cover:

- Shared: the Zod schemas for requests, responses and the parsed form values.
- Solver: scoring, scheduling rules, insertion, 2-opt, the validator, and that the output is the same for the same input.
- Places and data: reading OSM tags, opening hours, categories and defaults.
- Travel: the estimate, the OpenRouteService client, and the cache layers, including a Redis that fails.
- API: every route with Fastify's inject, input validation, the error format, rate limits, CORS and the Lambda handler with a fake Function URL event.
- Prompt parser: the regex patterns (including things that should not match), provider fallback order, invalid model output, instructions hidden in the text and the daily cap.
- Frontend: the pure code for board moves, locking, form values, saved trips storage and the API client. There are no browser tests. The screens were checked by hand.

## Deployment

The deployment is prepared as code and config, and has not been run by the author of the code. The target:

- Frontend: built by Vite, stored in a private S3 bucket and served through CloudFront.
- Backend: one Lambda function (Node 20) with a Function URL. `make lambda-build` bundles it into `backend/lambda-dist/lambda.zip`.
- Database: Neon Postgres. Run `make migrate` and `make ingest` once from your own computer with `DATABASE_URL` pointing at Neon.
- Secrets: AWS SSM Parameter Store. If `SSM_PREFIX` is set, the Lambda loads every parameter under that path into its environment at start.
- Deploys: `.github/workflows/deploy.yml`, started by hand. It signs in to AWS with GitHub OIDC, so there are no stored access keys. All names (bucket, distribution, function, role, region, API address) are GitHub repository variables.
- Fallback: `backend/Dockerfile` builds a container that runs the same server. It can run on Render, Fly.io or any host that runs containers. Build it from the repository root with `make docker-build`.

There is no managed Redis in this setup. The travel cache is in memory, so each Lambda container starts with an empty cache.

## Assumptions and limitations

- Opening hours come from OpenStreetMap. Many places have none or have a format the parser does not read. For those, the app uses a default for the category, for example museums closed on Monday. These defaults are estimates.
- Popularity is not measured. It is estimated from OSM tags (see above), so it is only a rough sign of how well known a place is.
- Visit lengths and entrance costs are also category defaults, not real data.
- Travel times are either an estimate from distance or OpenRouteService walking times. There is no public transport routing. The board says which source was used. Saved trips do not record it.
- The dashed lines on the map join the stops of a day in order. They are not routes.
- The planner treats a visit as ending at closing time at the latest, which is stricter than many real places.
- The data covers Tokyo and Kyoto only. Some place names in OSM are duplicated, so two different places can show the same name.
- The prompt parser is optional. Without a key it uses simple text matching that only knows a fixed set of words and patterns. It never plans a trip. It only suggests values for the form.
- Saved trips expire on the server after 90 days. The server keeps at most 5000.
- Rate limits and caches live in memory of one server instance.

## Future work

- A remove-stop button with an exclude list for the planner.
- Wikivoyage data for better descriptions and visit lengths.
- Real public transport routing.
- English and Japanese user interface.
- Share links for trips.
- Calendar (ICS) export.
- Simulated annealing as an extra improvement step after 2-opt.

## Credits

Place data from OpenStreetMap contributors (ODbL). Walking times from OpenRouteService. Map tiles from OpenFreeMap, based on OpenMapTiles and OpenStreetMap data.
