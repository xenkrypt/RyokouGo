import { itinerarySchema } from '@ryokougo/shared';
import type {
  Category,
  OpeningHours,
  Pace,
  Place,
  TripRequest,
} from '@ryokougo/shared';
import { describe, expect, it } from 'vitest';
import { solve } from './solve.js';
import { makePlace } from './test-fixtures.js';
import { validateItinerary } from './validate.js';

function makeRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

type Random = () => number;

function whole(random: Random, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

function pick<Item>(random: Random, items: readonly Item[]): Item {
  return items[whole(random, 0, items.length - 1)];
}

const categories: Category[] = [
  'temple_shrine',
  'museum',
  'park',
  'food',
  'shopping',
  'landmark',
];
const paces: Pace[] = ['relaxed', 'normal', 'packed'];

function randomHours(random: Random): OpeningHours {
  return [0, 1, 2, 3, 4, 5, 6].map(() => {
    if (random() < 0.3) return [];
    const open = whole(random, 360, 780);
    const close = Math.min(1440, open + whole(random, 45, 600));
    return [{ open, close }];
  });
}

function randomPlaces(random: Random, count: number): Place[] {
  return Array.from({ length: count }, (_, i) =>
    makePlace({
      id: `p${i}`,
      category: pick(random, categories),
      lat: whole(random, 0, 40),
      lng: whole(random, 0, 40),
      visitMinutes: whole(random, 15, 150),
      costJpy: pick(random, [0, 500, 1000, 2500]),
      popularity: whole(random, 1, 5),
      openingHours: randomHours(random),
    }),
  );
}

function randomRequest(random: Random, places: Place[]): TripRequest {
  const days = whole(random, 1, 3);
  const startMinute = whole(random, 480, 600);
  const someIds = () =>
    places.map((place) => place.id).filter(() => random() < 0.15);

  return {
    destinationSlug: 'test',
    days,
    startWeekday: whole(random, 0, 6),
    startMinute,
    // Some windows are very tight.
    endMinute: startMinute + whole(random, 60, 600),
    interests: categories.filter(() => random() < 0.4),
    pace: pick(random, paces),
    budgetPerDayJpy: random() < 0.5 ? whole(random, 0, 4000) : undefined,
    mustSee: [...someIds().slice(0, 3), ...(random() < 0.1 ? ['ghost'] : [])],
    lockedStops: someIds()
      .slice(0, 3)
      .map((placeId) => ({ placeId, day: whole(random, 1, days + 1) })),
  };
}

describe('solver on random cases', () => {
  it('never returns an itinerary that breaks a rule', () => {
    const random = makeRandom(2024);
    let casesWithStops = 0;
    let casesWithDropped = 0;
    let casesWithClosedDays = 0;

    for (let round = 0; round < 400; round++) {
      const places = randomPlaces(random, whole(random, 3, 14));
      const request = randomRequest(random, places);
      // A made-up travel time that depends on the coordinates, not on the real estimate.
      const byId = new Map(places.map((place) => [place.id, place]));
      const travel = (fromId: string, toId: string) => {
        if (fromId === toId) return 0;
        const from = byId.get(fromId)!;
        const to = byId.get(toId)!;
        return 1 + Math.abs(from.lat - to.lat) + Math.abs(from.lng - to.lng);
      };

      const result = solve(request, places, travel);

      expect(itinerarySchema.safeParse(result).success).toBe(true);
      expect(
        validateItinerary(result, places, request),
        `round ${round}`,
      ).toEqual([]);

      if (result.days.some((day) => day.stops.length > 0)) casesWithStops++;
      if (result.dropped.length > 0) casesWithDropped++;
      if (
        places.some((place) =>
          place.openingHours.some((day) => day.length === 0),
        )
      ) {
        casesWithClosedDays++;
      }
    }

    // Guards against a test that passes only because every plan is empty.
    expect(casesWithStops).toBeGreaterThan(200);
    expect(casesWithDropped).toBeGreaterThan(20);
    expect(casesWithClosedDays).toBeGreaterThan(200);
  });
});
