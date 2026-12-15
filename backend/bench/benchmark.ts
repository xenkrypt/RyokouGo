import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Itinerary, Place, TripRequest } from '@ryokougo/shared';
import { pool } from '../src/db/client.js';
import { loadPlaces } from '../src/db/load-places.js';
import { chooseCandidates } from '../src/solver/score.js';
import { solve } from '../src/solver/solve.js';
import type { TravelLookup } from '../src/solver/types.js';
import { validateItinerary } from '../src/solver/validate.js';
import { estimateTravelMinutes } from '../src/travel/estimate.js';
import {
  nearestNeighbourPlan,
  planToItinerary,
  randomPlan,
} from './baselines.js';
import { describeMachine } from './machine.js';

const DESTINATIONS = ['kyoto', 'tokyo'];
const CANDIDATE_COUNTS = [10, 25, 50];
const TRIP_DAYS = [1, 2, 3];
const RANDOM_SEEDS = 20;
// Timed runs for each measurement, after one warm-up run that is not counted.
const TIMED_RUNS = 7;

const METHODS = ['random', 'nearest neighbour', 'RyokouGo'] as const;
type Method = (typeof METHODS)[number];

// The same for every method and every case, except the number of days.
const BASE_REQUEST: Omit<TripRequest, 'destinationSlug' | 'days'> = {
  startWeekday: 3,
  startMinute: 9 * 60,
  endMinute: 18 * 60,
  interests: ['temple_shrine', 'museum', 'landmark'],
  pace: 'normal',
  mustSee: [],
  lockedStops: [],
};

type MethodResult = {
  method: Method;
  validRuns: number;
  totalRuns: number;
  // Averages over the valid runs. Null when no run was valid.
  score: number | null;
  travel: number | null;
  stops: number | null;
  ms: number;
};

type CaseResult = {
  destination: string;
  days: number;
  candidateCount: number;
  results: MethodResult[];
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

// Runs once to warm up, then times several runs and returns the median.
function measure<T>(run: () => T): { output: T; ms: number } {
  const output = run();
  const times: number[] = [];
  for (let i = 0; i < TIMED_RUNS; i++) {
    const start = performance.now();
    run();
    times.push(performance.now() - start);
  }
  return { output, ms: median(times) };
}

function makeTravelLookup(candidates: Place[]): TravelLookup {
  const minutes = new Map<string, number>();
  for (const from of candidates) {
    for (const to of candidates) {
      minutes.set(`${from.id}|${to.id}`, estimateTravelMinutes(from, to));
    }
  }
  return (fromId, toId) => {
    const value = minutes.get(`${fromId}|${toId}`);
    if (value === undefined) throw new Error(`No travel time for ${fromId}`);
    return value;
  };
}

// Only itineraries that pass validateItinerary count.
function summarise(
  method: Method,
  itineraries: Itinerary[],
  ms: number,
  candidates: Place[],
  request: TripRequest,
): MethodResult {
  const valid = itineraries.filter((itinerary) => {
    const violations = validateItinerary(itinerary, candidates, request);
    if (violations.length > 0) {
      console.error(`${method} produced an invalid itinerary:`, violations);
      if (method === 'RyokouGo') process.exitCode = 1;
    }
    return violations.length === 0;
  });

  return {
    method,
    validRuns: valid.length,
    totalRuns: itineraries.length,
    score: mean(valid.map((itinerary) => itinerary.totalScore)),
    travel: mean(valid.map((itinerary) => itinerary.totalTravelMinutes)),
    stops: mean(
      valid.map((itinerary) =>
        itinerary.days.reduce((sum, day) => sum + day.stops.length, 0),
      ),
    ),
    ms,
  };
}

function runCase(
  destination: string,
  places: Place[],
  candidateCount: number,
  days: number,
): CaseResult {
  const request: TripRequest = {
    ...BASE_REQUEST,
    destinationSlug: destination,
    days,
  };
  const candidates = chooseCandidates(places, request).slice(0, candidateCount);
  const travel = makeTravelLookup(candidates);

  // Random: 20 seeds. The time is the median over those 20 runs.
  const randomRun = (seed: number) =>
    planToItinerary(
      randomPlan(candidates, request, travel, seed),
      request,
      travel,
    );
  randomRun(0);
  const randomTimes: number[] = [];
  const randomOutputs: Itinerary[] = [];
  for (let seed = 1; seed <= RANDOM_SEEDS; seed++) {
    const start = performance.now();
    randomOutputs.push(randomRun(seed));
    randomTimes.push(performance.now() - start);
  }

  const nearest = measure(() =>
    planToItinerary(
      nearestNeighbourPlan(candidates, request, travel),
      request,
      travel,
    ),
  );
  const ryokougo = measure(() => solve(request, candidates, travel));

  return {
    destination,
    days,
    candidateCount,
    results: [
      summarise(
        'random',
        randomOutputs,
        median(randomTimes),
        candidates,
        request,
      ),
      summarise(
        'nearest neighbour',
        [nearest.output],
        nearest.ms,
        candidates,
        request,
      ),
      summarise(
        'RyokouGo',
        [ryokougo.output],
        ryokougo.ms,
        candidates,
        request,
      ),
    ],
  };
}

function fmt(value: number | null, digits: number): string {
  return value === null ? 'n/a' : value.toFixed(digits);
}

function resultRow(label: string, result: MethodResult): string {
  const invalid = result.totalRuns - result.validRuns;
  return (
    `| ${label} | ${result.method} | ${fmt(result.score, 1)} | ${fmt(result.travel, 1)} ` +
    `| ${fmt(result.stops, 1)} | ${fmt(result.ms, 2)} | ${invalid} of ${result.totalRuns} |`
  );
}

function caseTable(cases: CaseResult[]): string[] {
  const lines = [
    '| Case | Method | Score | Travel (min) | Stops | Runtime (ms) | Invalid outputs |',
    '|---|---|---|---|---|---|---|',
  ];
  for (const item of cases) {
    const label = `${item.destination}, ${item.days} day${item.days > 1 ? 's' : ''}, ${item.candidateCount} places`;
    for (const result of item.results) lines.push(resultRow(label, result));
  }
  return lines;
}

function averageTable(cases: CaseResult[]): string[] {
  const lines = [
    '| Method | Score | Travel (min) | Stops | Travel per stop (min) | Runtime (ms) | Invalid outputs |',
    '|---|---|---|---|---|---|---|',
  ];
  for (const method of METHODS) {
    const results = cases.map((item) =>
      item.results.find((result) => result.method === method)!,
    );
    const average = (pick: (result: MethodResult) => number | null) =>
      mean(results.map(pick).filter((value) => value !== null));

    const score = average((result) => result.score);
    const travel = average((result) => result.travel);
    const stops = average((result) => result.stops);
    const runs = results.reduce((sum, result) => sum + result.totalRuns, 0);
    const valid = results.reduce((sum, result) => sum + result.validRuns, 0);
    const perStop = travel !== null && stops ? travel / stops : null;

    lines.push(
      `| ${method} | ${fmt(score, 1)} | ${fmt(travel, 1)} | ${fmt(stops, 1)} | ${fmt(perStop, 2)} ` +
        `| ${fmt(
          average((result) => result.ms),
          2,
        )} | ${runs - valid} of ${runs} |`,
    );
  }
  return lines;
}

// Compares the RyokouGo score with a baseline, case by case.
function compareScores(cases: CaseResult[], baseline: Method): string[] {
  let wins = 0;
  let ties = 0;
  const losses: string[] = [];

  for (const item of cases) {
    const mine = item.results.find((r) => r.method === 'RyokouGo')!.score;
    const theirs = item.results.find((r) => r.method === baseline)!.score;
    if (mine === null || theirs === null) continue;

    if (mine > theirs) wins++;
    else if (mine === theirs) ties++;
    else {
      losses.push(
        `- ${item.destination}, ${item.days} day(s), ${item.candidateCount} places: ` +
          `RyokouGo ${mine.toFixed(1)}, ${baseline} ${theirs.toFixed(1)}`,
      );
    }
  }

  return [
    `Against ${baseline}: RyokouGo scored higher in ${wins} cases, equal in ${ties}, lower in ${losses.length} of ${cases.length}.`,
    ...losses,
  ];
}

async function main(): Promise<void> {
  const cases: CaseResult[] = [];
  for (const destination of DESTINATIONS) {
    const places = await loadPlaces(destination);
    if (places.length === 0) {
      throw new Error(`No places for ${destination}. Run make data first.`);
    }
    for (const candidateCount of CANDIDATE_COUNTS) {
      for (const days of TRIP_DAYS) {
        console.log(
          `Running ${destination}, ${days} day(s), ${candidateCount} places`,
        );
        cases.push(runCase(destination, places, candidateCount, days));
      }
    }
  }

  const report = [
    '# Benchmark results',
    '',
    `Date: ${new Date().toISOString().slice(0, 10)}`,
    '',
    '## Machine',
    '',
    ...describeMachine().map((line) => `- ${line}`),
    '',
    '## Setup',
    '',
    '- Places: the real Kyoto and Tokyo places in the database.',
    '- Travel times: the distance estimate, not OpenRouteService, so runs can be repeated.',
    `- Every method gets the same places, the same travel times and the same rules. The request is a Wednesday start, 09:00 to 18:00, normal pace, interests ${BASE_REQUEST.interests.join(', ')}, no budget limit.`,
    '- A case with N places uses the N best scoring places for those interests.',
    '- Score is the sum of popularity and interest bonuses of the visited places. Higher is better. Travel is not part of the score.',
    `- random: places in a random order, each put at a random position where it fits. Average over ${RANDOM_SEEDS} seeds.`,
    '- nearest neighbour: each day starts with the best scoring place that fits, then goes to the closest place that still fits.',
    '- RyokouGo: greedy insertion and 2-opt, as used by the API.',
    `- Runtime: median of ${TIMED_RUNS} timed runs after one warm-up run (random: median over its ${RANDOM_SEEDS} seed runs). It covers planning and building the itinerary, not loading data or building the travel table.`,
    '- Invalid outputs failed validateItinerary. They are left out of the averages.',
    '',
    '## Averages over all cases',
    '',
    ...averageTable(cases),
    '',
    '## Score comparison',
    '',
    ...compareScores(cases, 'nearest neighbour'),
    '',
    ...compareScores(cases, 'random'),
    '',
    '## All cases',
    '',
    ...caseTable(cases),
    '',
  ].join('\n');

  console.log(`\n${report}`);
  await writeFile(path.join(import.meta.dirname, 'results.md'), report);
  console.log('Written to backend/bench/results.md');
}

try {
  await main();
} catch (error) {
  console.error('benchmark failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
