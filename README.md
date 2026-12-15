<div align="center">

# 🗾 RyokouGo

**A trip planner for Tokyo and Kyoto that builds day-by-day itineraries which respect opening hours, travel time and your daily limits.**

[![CI](https://github.com/xenkrypt/RyokouGo/actions/workflows/ci.yml/badge.svg)](https://github.com/xenkrypt/RyokouGo/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres-Neon-4169E1?logo=postgresql&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-427%20tests-6E9F18?logo=vitest&logoColor=white)

[Live demo](https://ryokougo.vercel.app) · [How the solver works](#how-the-solver-works) · [Architecture](#architecture) · [Benchmark](#benchmark) · [API](#api-overview) · [Run it locally](#running-locally)

</div>

---

## Contents

- [At a glance](#at-a-glance)
- [What it does](#what-it-does)
- [Engineering highlights](#engineering-highlights)
- [How the solver works](#how-the-solver-works)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Benchmark](#benchmark)
- [API overview](#api-overview)
- [Running locally](#running-locally)
- [Testing](#testing)
- [Deployment](#deployment)
- [Design decisions and trade-offs](#design-decisions-and-trade-offs)
- [Assumptions and limitations](#assumptions-and-limitations)
- [Future work](#future-work)
- [Credits](#credits)

## Live demo

**<https://ryokougo.vercel.app>**

The API runs on Render's free plan and sleeps when idle, so the first request after a pause can take up to a minute. See [Deployment](#deployment) for how it is hosted.

## At a glance

|              |                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**  | Turn a few preferences into a feasible multi-day plan: opening hours, travel time, pace and budget all have to hold at once.                                        |
| **Approach** | Deterministic solver (greedy insertion, then 2-opt per day) behind a Fastify API, with an independent validator that checks every plan before it leaves the server. |
| **Data**     | 448 places from OpenStreetMap (240 in Tokyo, 208 in Kyoto), loaded into Postgres.                                                                                   |
| **Result**   | In the benchmark, 76.1 average score against 69.0 for a nearest-neighbour planner, 0 invalid plans, about 2.4 ms per plan.                                          |
| **Quality**  | 427 automated tests across three packages. None of them uses the network, a database or Redis.                                                                      |
| **Stack**    | TypeScript, React, Vite, Tailwind, MapLibre, Fastify, Zod, Postgres (Neon), Vitest.                                                                                 |

## What it does

```mermaid
flowchart LR
  A["1. Set the trip<br/>destination, days, hours"] --> B["2. Choose tastes<br/>interests, pace, budget,<br/>must-see places"]
  B --> C["3. Plan trip<br/>one column per day"]
  C --> D["4. Adjust<br/>drag stops, lock the ones you like"]
  D --> E["5. Re-optimize<br/>locked stops stay, the rest is replanned"]
  E --> D
  E --> F["6. Save<br/>kept on the device, openable<br/>from the server for 90 days"]
```

1. Pick a destination, number of days (1 to 5), the weekday the trip starts, and the hours you want to be out each day.
2. Choose interests, a pace (relaxed, normal or packed) and an optional budget per day in yen.
3. Optionally pick up to 10 must-see places from a searchable list. Or write a sentence about the trip and press **Fill form**, which fills in the fields for you to check.
4. Press **Plan trip**. The planner returns one column per day with arrival and departure times, travel minutes between stops and a list of places it could not fit, with the reason.
5. Drag stops within a day or to another day, or lock a stop. Times shown on the board are marked as out of date until you press **Re-optimize**, because the app never shows times it has not computed.
6. **Re-optimize** keeps your locked stops where they are and replans the rest.
7. Save the trip. Saved trips are listed on the device and can be opened again from the server for 90 days.

## Engineering highlights

| Area                            | What was done                                                                                                                                                                               | Why it matters                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Deterministic core**          | The solver is a plain function. The same request, places and travel times always give the same itinerary.                                                                                   | Easy to test, benchmark and debug. No hidden state.                                          |
| **Two layers of rule checking** | One function checks the hard rules and every solver step asks it. A separate validator, which shares no code with it, checks the finished plan again at the API edge.                       | A bug in the solver cannot send an invalid plan to a user. The API returns an error instead. |
| **One schema for everything**   | Zod schemas in `shared/` validate requests, responses, saved data and model output. The types come from the same schemas.                                                                   | Frontend and backend cannot drift apart.                                                     |
| **Honest UI**                   | After a drag, times are marked out of date until the planner has recomputed them.                                                                                                           | The app never shows a time it has not calculated.                                            |
| **Graceful degradation**        | No routing key: distance estimates. No Redis: in-memory cache. No model key: regex parser. A failing Redis is covered by tests.                                                             | Every optional service can be missing without breaking the app.                              |
| **Safe LLM use**                | The model only suggests form values. Its output is validated, and it never plans a trip. Logs hold the text length and a failure reason, never the text or a key. A daily cap limits calls. | Prompt injection cannot change a plan, only a form field the user then checks.               |
| **Tested without the network**  | External services are replaced by small, labelled fakes.                                                                                                                                    | Fast, repeatable tests that run the same on CI.                                              |
| **Measured, not claimed**       | A benchmark compares the planner with random placement and nearest neighbour on the same inputs, and the README reports the case it loses.                                                  | Honest numbers, and a method anyone can re-run.                                              |
| **Portable deployment**         | The same Fastify app runs as an AWS Lambda handler or as a container (`backend/Dockerfile`).                                                                                                | Hosting can change without code changes.                                                     |

## How the solver works

The solver lives in `backend/src/solver`.

```mermaid
flowchart TD
  R["Trip request"] --> C["Choose candidates<br/>best 50 by score, plus every<br/>must-see and locked place"]
  C --> L["Place locked stops<br/>on their days, in order"]
  L --> M["Insert must-see places<br/>at the position that adds the least time"]
  M --> G["Greedy insertion<br/>add the place with the best<br/>score per added minute"]
  G --> O["2-opt on each day<br/>reverse parts of the route when it<br/>gets shorter and still follows the rules"]
  O --> G2["Run insertion once more<br/>shorter routes can free up time"]
  G2 --> V{"Independent validator"}
  V -- "valid" --> OK["Itinerary returned"]
  V -- "any violation" --> ERR["500, never returned to the user"]
```

**Scoring.** Every place has a score. It starts with a popularity value from 1 to 5, estimated from OpenStreetMap tags (a Wikidata or Wikipedia link, a UNESCO World Heritage tag, a tourism tag). A place in a category you asked for gets 3 more points. A must-see place gets 100 more, so it ranks above everything else. These numbers are guesses and are listed in `backend/src/solver/constants.ts`. Before planning, only the 50 best candidates are kept, plus all must-see and locked places.

**Hard rules.** A day is only accepted if all of these hold:

- Each visit fits inside an opening period of that weekday. If you arrive early, the planner waits for opening. The visit has to be finished by closing time.
- The day finishes before your end time.
- The number of stops is within the pace limit (4, 6 or 8 per day).
- The estimated entrance costs of the day stay within your budget, if you set one.
- Locked stops stay on their day and keep their order.

**Greedy insertion.** Locked stops are placed first. Then must-see places are placed one by one at the position where they add the least time. After that the planner repeatedly adds the place with the best score per added minute, trying every day and every position, until nothing else fits.

**2-opt.** For each day, the planner tries reversing parts of the route. It keeps a reversal when the day still follows all rules and the total travel time gets shorter. Locked stops are never swapped with each other. Shorter routes can free up time, so the planner runs the insertion step once more at the end.

## Architecture

```mermaid
flowchart LR
  Browser["Browser<br/>React, MapLibre"] -->|"JSON over HTTP"| API["API<br/>Fastify, with the solver inside"]
  Browser -->|"map tiles"| Tiles["OpenFreeMap tiles"]
  API --> DB[("Postgres<br/>places, saved trips")]
  API --> Cache["Travel time cache<br/>in-memory LRU, optional Redis"]
  API -->|"walking times, optional key"| ORS["OpenRouteService"]
  API -.->|"optional"| LLM["Gemini or Groq<br/>prompt parser"]
```

### What happens on `POST /solve`

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as API (Fastify)
  participant D as Postgres
  participant T as Travel times
  participant S as Solver
  participant V as Validator

  B->>A: POST /solve (trip request)
  A->>A: Validate the body with Zod (400 if invalid)
  A->>D: Load places of the destination
  D-->>A: Places (404 if the destination is unknown)
  A->>A: Check every place id in the request (400 if unknown)
  A->>T: Travel times for the chosen candidates
  Note over T: In-memory LRU, then optional Redis,<br/>then OpenRouteService or a distance estimate
  T-->>A: Minutes between places and the source used
  A->>S: Plan the trip
  S-->>A: Itinerary
  A->>V: Check every rule again
  alt no violations
    V-->>A: OK
    A-->>B: 200 with the itinerary and the travel time source
  else any violation
    V-->>A: Violations
    A-->>B: 500, error logged on the server
  end
```

### Repository layout

```text
shared/       Zod schemas and the types made from them. Used by backend and frontend.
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
  bench/      benchmark and load test
frontend/
  src/
    components/   sidebar, board, map, saved trips
    lib/          board state, form state, time helpers, saved trips storage
.github/workflows/   ci.yml (lint, build, test) and deploy.yml (manual AWS deploy)
render.yaml, vercel.json   deploy config for Render (API) and Vercel (frontend)
```

## Tech stack

| Layer           | Technology                                                                       | Why                                                                |
| --------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Language        | TypeScript 6                                                                     | One language everywhere, shared types                              |
| Validation      | Zod 4                                                                            | One schema checks requests, responses, saved data and model output |
| Frontend        | React 19, Vite 7, Tailwind CSS 4                                                 | Small setup, fast dev server                                       |
| Map             | MapLibre GL JS 6 with OpenFreeMap tiles                                          | Open source, no API key                                            |
| Drag and drop   | dnd-kit                                                                          | Keyboard support for dragging stops                                |
| API             | Fastify 5                                                                        | Schema-friendly, simple to test with inject                        |
| Database        | Postgres, hosted on Neon                                                         | Places and saved trips                                             |
| Cache           | In-memory LRU, optional Redis                                                    | Travel times are expensive to fetch                                |
| Travel times    | Distance estimate, or OpenRouteService walking times                             | Works without a key, better with one                               |
| Optional parser | Gemini or Groq over plain fetch                                                  | Turns a sentence into form values                                  |
| Tests           | Vitest                                                                           | Same runner for all packages                                       |
| CI              | GitHub Actions                                                                   | Lint, build and test on every push                                 |
| Hosting         | Render (API), Vercel (frontend), Neon (database). An AWS setup is also prepared. | See [Deployment](#deployment)                                      |

## Benchmark

The benchmark compares three ways of planning the same trips: random placement, a nearest-neighbour planner, and the RyokouGo planner. All three use the same places, the same travel times and the same rule checks. It ran on 18 cases (Tokyo and Kyoto, 1 to 3 days, 10, 25 and 50 candidate places). The table is copied from `backend/bench/results.md`, dated 2026-12-15.

Machine: Intel Core i5-10300H (8 logical cores), 15.8 GB memory, Windows 10.0.26300, Node v22.14.0.

| Method            |    Score | Travel (min) |    Stops | Travel per stop (min) | Runtime (ms) | Invalid outputs |
| ----------------- | -------: | -----------: | -------: | --------------------: | -----------: | --------------: |
| random            |     70.4 |        275.6 |      9.9 |                 27.80 |         0.42 |        0 of 360 |
| nearest neighbour |     69.0 |        118.6 |      9.7 |                 12.27 |         0.38 |         0 of 18 |
| **RyokouGo**      | **76.1** |        138.1 | **10.6** |                 13.01 |         2.43 |         0 of 18 |

Against nearest neighbour, RyokouGo scored higher in 11 cases, equal in 6 and lower in 1 of 18. The lower case is Kyoto, 3 days, 25 places (123.0 against 130.0). The score counts popularity and interest bonuses of the visited places, not travel. RyokouGo fits more stops into the same days, so its total travel is higher than nearest neighbour's, while its travel per stop is similar.

> These numbers come from estimated travel times (not OpenRouteService), so runs can be repeated. They were measured on one development laptop, not on a server. The full table of all cases is in `backend/bench/results.md`. Re-run it with `make bench`.

## API overview

| Method and path                 | What it does                                                                               | Limit per minute per IP |
| ------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------: |
| `GET /health`                   | Returns `{"status":"ok"}`                                                                  |                      60 |
| `GET /destinations`             | Destinations with place counts per category                                                |                      60 |
| `GET /places?destination=kyoto` | Places of a destination, optional `category` filter                                        |                      60 |
| `POST /solve`                   | Plans a trip from a trip request. Returns the itinerary and the travel time source         |                      20 |
| `POST /reoptimize`              | Plans again with the current itinerary and the stops to keep fixed                         |                      20 |
| `POST /itineraries`             | Saves an itinerary that passes the validator. Returns its id                               |                      20 |
| `GET /itineraries/:id`          | Loads a saved itinerary                                                                    |                      60 |
| `POST /parse-prompt`            | Turns up to 500 characters of text into suggested form values and says which parser did it |                       5 |

Errors always have the form `{"error": {"code", "message"}}`, with a list of `issues` for requests that failed validation. The limits are kept in memory, so with several server instances (for example on Lambda) they are approximate.

<details>
<summary>Example: plan a 2-day Kyoto trip</summary>

```bash
curl -X POST http://localhost:3000/solve \
  -H "content-type: application/json" \
  -d '{
    "destinationSlug": "kyoto",
    "days": 2,
    "startWeekday": 2,
    "startMinute": 540,
    "endMinute": 1080,
    "interests": ["temple_shrine", "park", "food"],
    "pace": "normal",
    "mustSee": [],
    "lockedStops": []
  }'
```

`startWeekday` uses 0 for Sunday. `startMinute` and `endMinute` are minutes after midnight (540 is 09:00, 1080 is 18:00). The response holds `itinerary` (days, stops with arrival and departure minutes, the places that were dropped and why) and `travelSource`.

</details>

## Running locally

Prerequisites: Node.js 20 or newer, npm, Docker (for Postgres and Redis) and make.

```bash
cp .env.example .env
make install
make data
make dev
```

Open a second terminal for the frontend:

```bash
make dev-web
```

The app is then at <http://localhost:5173> and the API at <http://localhost:3000>. Edit `.env` first: set the Postgres user and password, and use the same values in `DATABASE_URL`.

`make data` starts the containers, applies the migrations and loads the places. The first run downloads data from the Overpass API and waits between destinations, so it is not instant. The raw responses are saved in `backend/.cache`, which is not committed, and later runs reuse them.

**Using a hosted Postgres instead of Docker (for example Neon).** Put its pooled connection string in `DATABASE_URL`, then run `make migrate` and `make ingest` instead of `make data`.

Other commands: `make build`, `make lint`, `make test`, `make format`, `make bench`, `make db-down`, `make lambda-build`, `make docker-build`.

<details>
<summary>Environment variables (see <code>.env.example</code>)</summary>

| Name                                                                                             | Needed             | Used for                                                                 |
| ------------------------------------------------------------------------------------------------ | ------------------ | ------------------------------------------------------------------------ |
| `DATABASE_URL`                                                                                   | yes                | Postgres connection string                                               |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`, `REDIS_PORT`               | for docker compose | Creating the local containers                                            |
| `REDIS_URL`                                                                                      | no                 | Redis for the travel cache. Without it only the in-memory cache is used  |
| `OPENROUTESERVICE_API_KEY`                                                                       | no                 | Walking times from OpenRouteService. Without it, times are estimated     |
| `FRONTEND_ORIGIN`                                                                                | no                 | The one website allowed to call the API from a browser                   |
| `PORT`, `HOST`                                                                                   | no                 | Where the API listens                                                    |
| `RATE_LIMIT_MAX`                                                                                 | no                 | Replaces the request limits, for load testing only                       |
| `TRUST_PROXY`                                                                                    | no                 | Read the client IP from X-Forwarded-For. Only behind a proxy you control |
| `DB_POOL_MAX`                                                                                    | no                 | Most database connections                                                |
| `LLM_PROVIDERS`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `LLM_DAILY_CAP` | no                 | The optional prompt parser. Without them it uses simple text matching    |
| `SSM_PREFIX`                                                                                     | no                 | Lambda only. Loads secrets from AWS SSM Parameter Store                  |
| `VITE_API_URL`, `VITE_MAP_STYLE_URL`                                                             | no                 | Frontend: API address and map style (in `frontend/.env`)                 |

</details>

## Testing

```bash
make test
```

This builds the shared package first and then runs Vitest in all three packages. At the last run (2026-12-15) it ran 33 tests in `shared`, 311 in `backend` and 83 in `frontend` (427 in total), and they all passed. No test uses the network, a database or Redis. External services are replaced with small fakes that are labelled as fakes in the test files. CI runs lint, build and test on every push.

| Package             | What the tests cover                                                                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shared**          | The Zod schemas for requests, responses and the parsed form values.                                                                                                                      |
| **Solver**          | Scoring, scheduling rules, insertion, 2-opt, the validator, and that the output is the same for the same input.                                                                          |
| **Places and data** | Reading OSM tags, opening hours, categories and defaults.                                                                                                                                |
| **Travel**          | The estimate, the OpenRouteService client, and the cache layers, including a Redis that fails.                                                                                           |
| **API**             | Every route with Fastify's inject, input validation, the error format, rate limits, CORS and the Lambda handler with a fake Function URL event.                                          |
| **Prompt parser**   | The regex patterns (including things that should not match), provider fallback order, invalid model output, instructions hidden in the text, failure notes in the log and the daily cap. |
| **Frontend**        | The pure code for board moves, locking, form values, saved trips storage and the API client. There are no browser tests. The screens were checked by hand.                               |

## Deployment

```mermaid
flowchart LR
  GH["GitHub repo<br/>main branch"] -->|"auto deploy"| R["Render<br/>API container from<br/>backend/Dockerfile"]
  GH -->|"auto deploy"| V["Vercel<br/>static frontend build"]
  U["User's browser"] --> V
  V -->|"VITE_API_URL"| R
  R -->|"DATABASE_URL, pooled"| N[("Neon Postgres")]
```

**Current setup (Render, Vercel and Neon).** This is what the live demo runs on. The frontend is at <https://ryokougo.vercel.app> and the API at <https://ryokougo-api.onrender.com>.

| Part     | Where                             | Config                                                                                                             |
| -------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Database | Neon Postgres                     | Run `make migrate` and `make ingest` once from your own computer with `DATABASE_URL` pointing at Neon              |
| API      | Render, from `backend/Dockerfile` | [`render.yaml`](render.yaml). Set `DATABASE_URL` and `FRONTEND_ORIGIN` as secrets. `TRUST_PROXY` is already `true` |
| Frontend | Vercel                            | [`vercel.json`](vercel.json). Set `VITE_API_URL` to the Render address                                             |

Order of steps: create the Render service, copy its address into `VITE_API_URL` on Vercel, deploy the frontend, then set `FRONTEND_ORIGIN` on Render to the Vercel address (no trailing slash) so the browser's CORS check passes. On Render's free plan the API sleeps when idle, so the first request after a pause can take up to a minute.

<details>
<summary>Alternative: AWS (prepared as code, not run)</summary>

- Frontend: built by Vite, stored in a private S3 bucket and served through CloudFront.
- Backend: one Lambda function (Node 20) with a Function URL. `make lambda-build` bundles it into `backend/lambda-dist/lambda.zip`.
- Secrets: AWS SSM Parameter Store. If `SSM_PREFIX` is set, the Lambda loads every parameter under that path into its environment at start.
- Deploys: `.github/workflows/deploy.yml`, started by hand. It signs in to AWS with GitHub OIDC, so there are no stored access keys. All names (bucket, distribution, function, role, region, API address) are GitHub repository variables.
- Container fallback: `backend/Dockerfile` builds a container that runs the same server. Build it from the repository root with `make docker-build`.

</details>

There is no managed Redis in either setup. The travel cache is in memory, so each server instance starts with an empty cache.

## Design decisions and trade-offs

| Decision                                                                 | Why                                                                | What it costs                                                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Heuristic solver (greedy insertion and 2-opt) instead of an exact method | Plans take about 2 ms, and the result is easy to explain and test. | No optimality guarantee. In the benchmark it scored lower than nearest neighbour in 1 of 18 cases. |
| A second, independent validator                                          | Catches solver bugs before a user sees them.                       | The rules are written twice and have to be kept in step.                                           |
| Category defaults for opening hours, visit lengths and costs             | Works for places that have no data in OpenStreetMap.               | The defaults are estimates, not facts.                                                             |
| Popularity estimated from OSM tags                                       | No paid or rate-limited data source needed.                        | Only a rough sign of how well known a place is.                                                    |
| Times marked out of date after an edit                                   | The app never shows a time it has not computed.                    | The user has to press **Re-optimize** to see fresh times.                                          |
| In-memory rate limits and cache                                          | No extra service to run.                                           | Approximate across several instances. A new instance starts with an empty cache.                   |
| LLM parser only fills the form                                           | A wrong or hostile model answer cannot change a plan directly.     | It cannot plan from free text on its own.                                                          |

## Assumptions and limitations

- Opening hours come from OpenStreetMap. Many places have none or have a format the parser does not read. For those, the app uses a default for the category, for example museums closed on Monday. These defaults are estimates.
- Popularity is not measured. It is estimated from OSM tags (see above), so it is only a rough sign of how well known a place is.
- Visit lengths and entrance costs are also category defaults, not real data.
- Travel times are either an estimate from distance or OpenRouteService walking times. There is no public transport routing. The board says which source was used. Saved trips do not record it.
- The dashed lines on the map join the stops of a day in order. They are not routes.
- The planner treats a visit as ending at closing time at the latest, which is stricter than many real places.
- The data covers Tokyo and Kyoto only. Some place names in OSM are duplicated, so two different places can show the same name.
- Kyoto has fewer food places than the other categories (8, against 40 in every other category), so food-heavy Kyoto trips are thin.
- The prompt parser is optional. Without a key it uses simple text matching that only knows a fixed set of words and patterns. It never plans a trip. It only suggests values for the form.
- Saved trips expire on the server after 90 days. The server keeps at most 5000.
- Rate limits and caches live in memory of one server instance.

## Future work

- [ ] A remove-stop button with an exclude list for the planner.
- [ ] Wikivoyage data for better descriptions and visit lengths.
- [ ] Real public transport routing.
- [ ] English and Japanese user interface.
- [ ] Share links for trips.
- [ ] Calendar (ICS) export.
- [ ] Simulated annealing as an extra improvement step after 2-opt.

## Credits

Place data from [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL). Walking times from [OpenRouteService](https://openrouteservice.org). Map tiles from [OpenFreeMap](https://openfreemap.org), based on OpenMapTiles and OpenStreetMap data.
