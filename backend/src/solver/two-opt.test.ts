import { describe, expect, it } from 'vitest';
import { makePlace, makeRequest } from './test-fixtures.js';
import { improveDay, travelTotal } from './two-opt.js';

// Test fixtures: places on a line. Travel time between two places is the
// distance between their positions.
function lineContext(positions: Record<string, number>) {
  return {
    request: makeRequest(),
    travel: (from: string, to: string) =>
      Math.abs(positions[from] - positions[to]),
  };
}

function makeRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('improveDay', () => {
  it('shortens a route that goes back and forth', () => {
    // Order 0, 10, 1 costs 10 + 9 = 19. Visiting three points on a line can
    // never cost less than the distance from the first to the last, which is
    // 10 here, and 0, 1, 10 reaches it.
    const context = lineContext({ a: 0, b: 10, c: 1 });
    const day = ['a', 'b', 'c'].map((id) => makePlace({ id }));

    const improved = improveDay(day, 0, new Set(), context);

    expect(travelTotal(day, context)).toBe(19);
    expect(travelTotal(improved, context)).toBe(10);
  });

  it('keeps the same places', () => {
    const context = lineContext({ a: 0, b: 10, c: 1 });
    const day = ['a', 'b', 'c'].map((id) => makePlace({ id }));

    const improved = improveDay(day, 0, new Set(), context);

    expect(improved.map((place) => place.id).sort()).toEqual(['a', 'b', 'c']);
  });

  it('does not flip two locked places', () => {
    // Order m(0), l1(10), l2(9) costs 10 + 1 = 11. Swapping l1 and l2 would
    // cost 9 + 1 = 10, which is shorter, but both are locked.
    const context = lineContext({ m: 0, l1: 10, l2: 9 });
    const day = ['m', 'l1', 'l2'].map((id) => makePlace({ id }));

    const locked = improveDay(day, 0, new Set(['l1', 'l2']), context);
    const free = improveDay(day, 0, new Set(), context);

    expect(locked.map((place) => place.id)).toEqual(['m', 'l1', 'l2']);
    expect(free.map((place) => place.id)).toEqual(['m', 'l2', 'l1']);
  });

  it('leaves a route alone when no reversal is shorter', () => {
    const context = lineContext({ a: 0, b: 1, c: 2 });
    const day = ['a', 'b', 'c'].map((id) => makePlace({ id }));

    expect(improveDay(day, 0, new Set(), context)).toEqual(day);
  });

  it('never makes the route longer and never goes below the straight line', () => {
    const random = makeRandom(7);

    for (let round = 0; round < 200; round++) {
      const positions: Record<string, number> = {};
      const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
      ids.forEach((id) => {
        // Small enough that every ordering still fits in the day.
        positions[id] = Math.floor(random() * 30);
      });
      const shuffled = [...ids].sort(() => random() - 0.5);
      const day = shuffled.map((id) => makePlace({ id, visitMinutes: 10 }));
      const context = lineContext(positions);

      const improved = improveDay(day, 0, new Set(), context);

      const spread =
        Math.max(...Object.values(positions)) -
        Math.min(...Object.values(positions));
      expect(travelTotal(improved, context)).toBeLessThanOrEqual(
        travelTotal(day, context),
      );
      expect(travelTotal(improved, context)).toBeGreaterThanOrEqual(spread);
      expect(improved.map((place) => place.id).sort()).toEqual(ids);
    }
  });
});
