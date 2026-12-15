import { randomUUID } from 'node:crypto';
import type {
  DestinationSummary,
  Place,
  SavedItinerary,
} from '@ryokougo/shared';
import { buildApp } from '../app.js';
import type { Deps, NewItinerary } from '../deps.js';
import { solve } from '../solver/solve.js';
import { makePlace } from '../solver/test-fixtures.js';

// Test fixtures: made-up places and in-memory fakes. Nothing here touches a
// database, Redis or the network.

export const FRONTEND_ORIGIN = 'http://localhost:5173';

// Five places in the destination "test", open all day, 60 minutes each.
export const testPlaces: Place[] = ['p1', 'p2', 'p3', 'p4', 'p5'].map((id, i) =>
  makePlace({ id, lat: 35 + i * 0.01 }),
);

// A place that belongs to a different destination.
export const otherPlace = makePlace({
  id: 'other-1',
  destinationSlug: 'other',
});

const testDestinations: DestinationSummary[] = [
  {
    slug: 'test',
    name: 'Test City',
    country: 'Testland',
    center: { lat: 35, lng: 135 },
    boundingBox: { south: 34.9, west: 134.9, north: 35.1, east: 135.1 },
    placeCounts: {
      temple_shrine: 0,
      museum: 0,
      park: 0,
      food: 0,
      shopping: 0,
      landmark: 5,
    },
  },
];

export type FakeStore = {
  saved: NewItinerary[];
};

// Every pair of different places is 10 minutes apart.
export function makeFakeDeps(overrides: Partial<Deps> = {}): {
  deps: Deps;
  store: FakeStore;
} {
  const store: FakeStore = { saved: [] };
  const records = new Map<string, SavedItinerary>();

  const deps: Deps = {
    getDestinations: async () => testDestinations,
    getPlaces: async (slug) => {
      if (slug === 'test') return testPlaces;
      if (slug === 'other') return [otherPlace];
      return null;
    },
    saveItinerary: async (record) => {
      const id = randomUUID();
      store.saved.push(record);
      records.set(id, {
        id,
        name: record.name,
        destinationSlug: record.request.destinationSlug,
        request: record.request,
        itinerary: record.itinerary,
        createdAt: new Date().toISOString(),
      });
      return id;
    },
    loadItinerary: async (id) => records.get(id) ?? null,
    getTravelTimes: async () => ({
      minutes: (fromId, toId) => (fromId === toId ? 0 : 10),
      source: 'estimate',
    }),
    solve,
    // A fixed answer, so route tests never reach a model or a network.
    parsePrompt: async () => ({ constraints: { days: 2 }, source: 'regex' }),
    ...overrides,
  };
  return { deps, store };
}

export async function makeTestApp(
  overrides: Partial<Deps> = {},
  rateLimitMax?: number,
) {
  const { deps, store } = makeFakeDeps(overrides);
  const app = await buildApp(deps, {
    frontendOrigin: FRONTEND_ORIGIN,
    rateLimitMax,
  });
  return { app, store };
}
