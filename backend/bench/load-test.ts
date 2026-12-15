import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import autocannon from 'autocannon';
import type { TripRequest } from '@ryokougo/shared';
import { describeMachine } from './machine.js';

const PORT = 3101;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CONNECTIONS = 10;
const DURATION_SECONDS = 15;

// A normal Kyoto request: two days of temples and landmarks.
const request: TripRequest = {
  destinationSlug: 'kyoto',
  days: 2,
  startWeekday: 3,
  startMinute: 9 * 60,
  endMinute: 18 * 60,
  interests: ['temple_shrine', 'landmark'],
  pace: 'normal',
  mustSee: [],
  lockedStops: [],
};

const backendFolder = path.join(import.meta.dirname, '..');

// Runs the real server in its own process, so the load generator and the
// server do not share one event loop. The routing key is blanked and Redis
// points at a port nobody listens on, so travel times are always estimates
// (Redis could still hold routes saved by earlier runs). The rate limit is
// raised, because 10 connections would hit the normal one at once.
function startServer(): ChildProcess {
  return spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: backendFolder,
    env: {
      ...process.env,
      PORT: String(PORT),
      OPENROUTESERVICE_API_KEY: '',
      REDIS_URL: 'redis://127.0.0.1:1',
      RATE_LIMIT_MAX: '1000000',
    },
    stdio: 'ignore',
  });
}

async function waitForServer(server: ChildProcess): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error('The server stopped early');
    try {
      const response = await fetch(`${BASE_URL}/health`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('The server did not start within 20 seconds');
}

async function main(): Promise<void> {
  const server = startServer();
  try {
    await waitForServer(server);

    const probe = await fetch(`${BASE_URL}/solve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
    });
    const probeBody = (await probe.json()) as {
      itinerary?: { days: { stops: unknown[] }[] };
      travelSource?: string;
    };
    if (!probe.ok || probeBody.travelSource !== 'estimate') {
      throw new Error(
        `Probe request failed or did not use estimates: status ${probe.status}, source ${probeBody.travelSource}`,
      );
    }
    const stopCount = probeBody.itinerary?.days.reduce(
      (sum, day) => sum + day.stops.length,
      0,
    );
    console.log(
      `Probe request: status ${probe.status}, ${stopCount} stops, travel source ${probeBody.travelSource}`,
    );

    console.log(
      `Sending POST /solve for ${DURATION_SECONDS} seconds with ${CONNECTIONS} connections...`,
    );
    const result = await autocannon({
      url: `${BASE_URL}/solve`,
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      connections: CONNECTIONS,
      duration: DURATION_SECONDS,
    });

    console.log('');
    console.log(describeMachine().join('\n'));
    console.log(
      'These are local numbers from one development machine. The server, the load generator and Postgres (in Docker) all ran on it. Redis was not used. They are not production numbers.',
    );
    console.log('');
    console.log(`Requests: ${result.requests.total} in ${result.duration} s`);
    console.log(`Requests per second (average): ${result.requests.average}`);
    console.log(
      `Latency (ms): p50 ${result.latency.p50}, p97.5 ${result.latency.p97_5}, p99 ${result.latency.p99}`,
    );
    console.log(`2xx responses: ${result['2xx']}`);
    console.log(`Non-2xx responses: ${result.non2xx}`);
    console.log(
      `Connection errors: ${result.errors} (timeouts: ${result.timeouts})`,
    );
  } finally {
    server.kill();
  }
}

try {
  await main();
} catch (error) {
  console.error('load-test failed:', error);
  process.exitCode = 1;
}
