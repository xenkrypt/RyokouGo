import { describe, expect, it } from 'vitest';
import { chooseCandidates } from './score.js';
import { solve } from './solve.js';
import {
  flatTravel,
  makePlace,
  makeRequest,
  weekOpen,
} from './test-fixtures.js';

const MONDAY = 1;

function stopIds(itinerary: ReturnType<typeof solve>, dayIndex = 0): string[] {
  return itinerary.days[dayIndex].stops.map((stop) => stop.placeId);
}

describe('opening hours', () => {
  it('never schedules a place that is closed on that weekday', () => {
    const closedToday = makePlace({
      id: 'closed',
      popularity: 5,
      openingHours: weekOpen(0, 1440, [MONDAY]),
    });
    const openToday = makePlace({ id: 'open', popularity: 1 });

    const result = solve(
      makeRequest(),
      [closedToday, openToday],
      flatTravel(10),
    );

    expect(stopIds(result)).toEqual(['open']);
    expect(result.dropped).toEqual([]);
  });

  it('moves a place to the day it is open', () => {
    const closedMonday = makePlace({
      id: 'a',
      openingHours: weekOpen(0, 1440, [MONDAY]),
    });

    const result = solve(
      makeRequest({ days: 2 }),
      [closedMonday],
      flatTravel(10),
    );

    expect(stopIds(result, 0)).toEqual([]);
    expect(stopIds(result, 1)).toEqual(['a']);
  });

  it('wraps the weekday after Saturday back to Sunday', () => {
    // Day 1 is Saturday (6), day 2 is Sunday (0).
    const sundayOnly = makePlace({
      id: 'sunday',
      openingHours: weekOpen(0, 1440, [1, 2, 3, 4, 5, 6]),
    });
    const saturdayOnly = makePlace({
      id: 'saturday',
      openingHours: weekOpen(0, 1440, [0, 1, 2, 3, 4, 5]),
    });

    const result = solve(
      makeRequest({ days: 2, startWeekday: 6 }),
      [sundayOnly, saturdayOnly],
      flatTravel(10),
    );

    expect(stopIds(result, 0)).toEqual(['saturday']);
    expect(stopIds(result, 1)).toEqual(['sunday']);
  });

  it('waits until opening when the traveller arrives early', () => {
    // Day starts at 540 (09:00). The place opens at 600 (10:00) and takes 60 minutes.
    const lateOpener = makePlace({
      id: 'late',
      openingHours: weekOpen(600, 1200),
    });

    const result = solve(makeRequest(), [lateOpener], flatTravel(10));

    expect(result.days[0].stops).toEqual([
      {
        placeId: 'late',
        arriveMinute: 540,
        departMinute: 660,
        travelMinutesFromPrevious: 0,
      },
    ]);
  });

  it('waits at the second stop too', () => {
    // a: 540 to 600. Travel 10, arrives 610, b opens at 720, visit ends 780.
    const a = makePlace({ id: 'a' });
    const b = makePlace({ id: 'b', openingHours: weekOpen(720, 1200) });

    const result = solve(makeRequest(), [a, b], flatTravel(10));

    expect(result.days[0].stops).toEqual([
      {
        placeId: 'a',
        arriveMinute: 540,
        departMinute: 600,
        travelMinutesFromPrevious: 0,
      },
      {
        placeId: 'b',
        arriveMinute: 610,
        departMinute: 780,
        travelMinutesFromPrevious: 10,
      },
    ]);
  });

  it('rejects a visit that would end after closing', () => {
    // Starting at 540 with a 60 minute visit ends at 600, but the place closes at 590.
    const closesTooEarly = makePlace({
      id: 'early-close',
      openingHours: weekOpen(0, 590),
    });

    const result = solve(makeRequest(), [closesTooEarly], flatTravel(10));

    expect(stopIds(result)).toEqual([]);
  });

  it('accepts a visit that ends exactly at closing time', () => {
    const closesOnTime = makePlace({
      id: 'on-time',
      openingHours: weekOpen(0, 600),
    });

    const result = solve(makeRequest(), [closesOnTime], flatTravel(10));

    expect(stopIds(result)).toEqual(['on-time']);
  });
});

describe('day window, pace and budget', () => {
  const sixtyMinutePlaces = [
    makePlace({ id: 'a' }),
    makePlace({ id: 'b' }),
    makePlace({ id: 'c' }),
  ];

  it('does not plan past the end of the day', () => {
    // a ends at 600. b would arrive at 610 and end at 670, after the 660 limit.
    const result = solve(
      makeRequest({ endMinute: 660 }),
      sixtyMinutePlaces,
      flatTravel(10),
    );
    expect(result.days[0].stops).toHaveLength(1);
  });

  it('allows a last departure exactly at the end of the day', () => {
    const result = solve(
      makeRequest({ endMinute: 670 }),
      sixtyMinutePlaces,
      flatTravel(10),
    );
    expect(result.days[0].stops).toHaveLength(2);
    expect(result.days[0].stops[1].departMinute).toBe(670);
  });

  it.each([
    ['relaxed', 4],
    ['normal', 6],
    ['packed', 8],
  ] as const)('stops at the %s pace cap of %i', (pace, cap) => {
    // Ten short places easily fit in a day, so only the cap limits the plan.
    const places = Array.from({ length: 10 }, (_, i) =>
      makePlace({ id: `p${i}`, visitMinutes: 15 }),
    );

    const result = solve(makeRequest({ pace }), places, flatTravel(5));

    expect(result.days[0].stops).toHaveLength(cap);
  });

  it('keeps the daily cost within the budget', () => {
    const places = ['a', 'b', 'c'].map((id) =>
      makePlace({ id, costJpy: 1000 }),
    );

    const result = solve(
      makeRequest({ budgetPerDayJpy: 2500 }),
      places,
      flatTravel(10),
    );

    expect(result.days[0].stops).toHaveLength(2);
  });

  it('applies the budget to each day separately', () => {
    const places = ['a', 'b', 'c', 'd', 'e'].map((id) =>
      makePlace({ id, costJpy: 1000 }),
    );

    const result = solve(
      makeRequest({ days: 2, budgetPerDayJpy: 2000 }),
      places,
      flatTravel(10),
    );

    expect(result.days[0].stops).toHaveLength(2);
    expect(result.days[1].stops).toHaveLength(2);
  });

  it('never schedules a place that costs more than the whole daily budget', () => {
    const pricey = makePlace({ id: 'pricey', costJpy: 3000, popularity: 5 });
    const cheap = makePlace({ id: 'cheap', costJpy: 0, popularity: 1 });

    const result = solve(
      makeRequest({ budgetPerDayJpy: 2000 }),
      [pricey, cheap],
      flatTravel(10),
    );

    expect(stopIds(result)).toEqual(['cheap']);
  });
});

describe('must-see places', () => {
  it('includes a low-scoring must-see place even when the pace cap is reached', () => {
    const popular = Array.from({ length: 8 }, (_, i) =>
      makePlace({ id: `hit${i}`, popularity: 5, visitMinutes: 30 }),
    );
    const unpopular = makePlace({ id: 'low', popularity: 1, visitMinutes: 30 });

    const result = solve(
      makeRequest({ pace: 'relaxed', mustSee: ['low'] }),
      [...popular, unpopular],
      flatTravel(5),
    );

    expect(stopIds(result)).toContain('low');
    expect(result.days[0].stops).toHaveLength(4);
    expect(result.dropped).toEqual([]);
  });

  it('reports a must-see place that is closed', () => {
    const closed = makePlace({
      id: 'closed',
      openingHours: weekOpen(0, 1440, [MONDAY]),
    });

    const result = solve(
      makeRequest({ mustSee: ['closed'] }),
      [closed],
      flatTravel(10),
    );

    expect(stopIds(result)).toEqual([]);
    expect(result.dropped).toEqual([
      { placeId: 'closed', reason: 'closed on every day it could be visited' },
    ]);
  });

  it('reports a must-see place that is over the daily budget', () => {
    const pricey = makePlace({ id: 'pricey', costJpy: 5000 });

    const result = solve(
      makeRequest({ mustSee: ['pricey'], budgetPerDayJpy: 1000 }),
      [pricey],
      flatTravel(10),
    );

    expect(result.dropped).toEqual([
      { placeId: 'pricey', reason: 'costs more than the daily budget' },
    ]);
  });

  it('reports a must-see place that is not in the destination', () => {
    const result = solve(
      makeRequest({ mustSee: ['missing'] }),
      [makePlace({ id: 'a' })],
      flatTravel(10),
    );

    expect(result.dropped).toEqual([
      { placeId: 'missing', reason: 'place not found in this destination' },
    ]);
  });

  it('reports a must-see place when there is no time left for it', () => {
    // The window is 120 minutes. a takes 60, then b needs 10 travel and 60 more.
    const a = makePlace({ id: 'a' });
    const b = makePlace({ id: 'b' });

    const result = solve(
      makeRequest({ endMinute: 660, mustSee: ['a', 'b'] }),
      [a, b],
      flatTravel(10),
    );

    expect(stopIds(result)).toEqual(['a']);
    expect(result.dropped).toEqual([
      { placeId: 'b', reason: 'no room left in the schedule' },
    ]);
  });

  it('reports a must-see place that is longer than the whole day', () => {
    const marathon = makePlace({ id: 'marathon', visitMinutes: 700 });

    const result = solve(
      makeRequest({ mustSee: ['marathon'] }),
      [marathon],
      flatTravel(10),
    );

    expect(result.dropped).toEqual([
      {
        placeId: 'marathon',
        reason: 'does not fit its opening hours within the day window',
      },
    ]);
  });

  it('does not list places that simply missed the cut', () => {
    const places = Array.from({ length: 10 }, (_, i) =>
      makePlace({ id: `p${i}` }),
    );

    const result = solve(
      makeRequest({ pace: 'relaxed' }),
      places,
      flatTravel(10),
    );

    expect(result.dropped).toEqual([]);
  });
});

describe('locked stops', () => {
  const free = [
    makePlace({ id: 'free1', popularity: 5 }),
    makePlace({ id: 'free2', popularity: 5 }),
  ];

  it('puts a locked place on its day and keeps the locked order', () => {
    const p = makePlace({ id: 'p', popularity: 1 });
    const q = makePlace({ id: 'q', popularity: 1 });

    const result = solve(
      makeRequest({
        days: 2,
        lockedStops: [
          { placeId: 'p', day: 2 },
          { placeId: 'q', day: 2 },
        ],
      }),
      [p, q, ...free],
      flatTravel(10),
    );

    expect(stopIds(result, 0)).not.toContain('p');
    expect(stopIds(result, 0)).not.toContain('q');
    const day2 = stopIds(result, 1);
    expect(day2.indexOf('p')).toBeGreaterThanOrEqual(0);
    expect(day2.indexOf('p')).toBeLessThan(day2.indexOf('q'));
  });

  it('keeps the reverse locked order when that is what was asked', () => {
    const p = makePlace({ id: 'p' });
    const q = makePlace({ id: 'q' });

    const result = solve(
      makeRequest({
        lockedStops: [
          { placeId: 'q', day: 1 },
          { placeId: 'p', day: 1 },
        ],
      }),
      [p, q, ...free],
      flatTravel(10),
    );

    const day1 = stopIds(result);
    expect(day1.indexOf('q')).toBeLessThan(day1.indexOf('p'));
  });

  it('keeps locked order even when swapping them would save travel', () => {
    // Places on a line, travel time is the distance. Locked order is p (at 10)
    // then q (at 0). The best route that keeps this order visits m (at 5) in
    // between: 5 + 5 = 10 minutes. Putting m first or last costs 15.
    const position: Record<string, number> = { p: 10, q: 0, m: 5 };
    const travel = (from: string, to: string) =>
      Math.abs(position[from] - position[to]);

    const result = solve(
      makeRequest({
        lockedStops: [
          { placeId: 'p', day: 1 },
          { placeId: 'q', day: 1 },
        ],
      }),
      [makePlace({ id: 'p' }), makePlace({ id: 'q' }), makePlace({ id: 'm' })],
      travel,
    );

    expect(stopIds(result)).toEqual(['p', 'm', 'q']);
    expect(result.totalTravelMinutes).toBe(10);
  });

  it('reports a lock on a day outside the trip', () => {
    const result = solve(
      makeRequest({ days: 2, lockedStops: [{ placeId: 'p', day: 5 }] }),
      [makePlace({ id: 'p' })],
      flatTravel(10),
    );

    expect(stopIds(result, 0)).toEqual([]);
    expect(stopIds(result, 1)).toEqual([]);
    expect(result.dropped).toEqual([
      { placeId: 'p', reason: 'locked day is outside the trip' },
    ]);
  });

  it('reports a lock on a day when the place is closed, and does not move it', () => {
    const closedMonday = makePlace({
      id: 'p',
      openingHours: weekOpen(0, 1440, [MONDAY]),
    });

    const result = solve(
      makeRequest({ days: 2, lockedStops: [{ placeId: 'p', day: 1 }] }),
      [closedMonday],
      flatTravel(10),
    );

    expect(stopIds(result, 0)).toEqual([]);
    expect(stopIds(result, 1)).toEqual([]);
    expect(result.dropped).toEqual([
      { placeId: 'p', reason: 'closed on every day it could be visited' },
    ]);
  });

  it('drops a place that is locked to two different days', () => {
    const result = solve(
      makeRequest({
        days: 2,
        lockedStops: [
          { placeId: 'p', day: 1 },
          { placeId: 'p', day: 2 },
        ],
      }),
      [makePlace({ id: 'p' })],
      flatTravel(10),
    );

    expect(result.dropped).toEqual([
      { placeId: 'p', reason: 'locked to more than one day' },
    ]);
  });
});

describe('scoring and candidates', () => {
  it('adds the interest bonus to the total score', () => {
    // Popularity 4 plus the interest bonus of 3.
    const museum = makePlace({ id: 'm', category: 'museum', popularity: 4 });

    const result = solve(
      makeRequest({ interests: ['museum'] }),
      [museum],
      flatTravel(10),
    );

    expect(result.totalScore).toBe(7);
  });

  it('adds the must-see bonus to the total score', () => {
    // Popularity 4, interest bonus 3 and must-see bonus 100.
    const museum = makePlace({ id: 'm', category: 'museum', popularity: 4 });

    const result = solve(
      makeRequest({ interests: ['museum'], mustSee: ['m'] }),
      [museum],
      flatTravel(10),
    );

    expect(result.totalScore).toBe(107);
  });

  it('ignores categories the traveller did not ask for', () => {
    const park = makePlace({ id: 'park', category: 'park' });
    const museum = makePlace({ id: 'museum', category: 'museum' });

    const result = solve(
      makeRequest({ interests: ['museum'] }),
      [park, museum],
      flatTravel(10),
    );

    expect(stopIds(result)).toEqual(['museum']);
  });

  it('treats an empty interest list as every category', () => {
    const park = makePlace({ id: 'park', category: 'park' });
    const museum = makePlace({ id: 'museum', category: 'museum' });

    const result = solve(makeRequest(), [park, museum], flatTravel(10));

    expect(stopIds(result).sort()).toEqual(['museum', 'park']);
  });

  it('includes a must-see place of a category that was not asked for', () => {
    const park = makePlace({ id: 'park', category: 'park' });

    const result = solve(
      makeRequest({ interests: ['museum'], mustSee: ['park'] }),
      [park],
      flatTravel(10),
    );

    expect(stopIds(result)).toEqual(['park']);
  });

  it('keeps the 50 best candidates plus must-see places', () => {
    const lowScoring = Array.from({ length: 55 }, (_, i) =>
      makePlace({ id: `low${String(i).padStart(2, '0')}`, popularity: 1 }),
    );
    const highScoring = Array.from({ length: 10 }, (_, i) =>
      makePlace({ id: `high${i}`, popularity: 5 }),
    );
    const request = makeRequest({ mustSee: ['low54'] });

    const candidates = chooseCandidates(
      [...lowScoring, ...highScoring],
      request,
    );
    const ids = candidates.map((place) => place.id);

    expect(candidates).toHaveLength(50);
    expect(highScoring.every((place) => ids.includes(place.id))).toBe(true);
    expect(ids).toContain('low54');
    expect(ids).not.toContain('low53');
  });

  it('keeps a locked place even when it would not make the top 50', () => {
    const others = Array.from({ length: 60 }, (_, i) =>
      makePlace({ id: `p${String(i).padStart(2, '0')}`, popularity: 5 }),
    );
    const locked = makePlace({ id: 'locked', popularity: 1 });
    const request = makeRequest({
      lockedStops: [{ placeId: 'locked', day: 1 }],
    });

    const candidates = chooseCandidates([...others, locked], request);

    expect(candidates.map((place) => place.id)).toContain('locked');
  });
});

describe('totals and determinism', () => {
  it('adds up the travel minutes', () => {
    const places = ['a', 'b', 'c'].map((id) =>
      makePlace({ id, visitMinutes: 30 }),
    );

    const result = solve(makeRequest(), places, flatTravel(7));

    // Three stops means two moves of 7 minutes.
    expect(result.totalTravelMinutes).toBe(14);
  });

  it('gives the same result for the same input', () => {
    const places = Array.from({ length: 12 }, (_, i) =>
      makePlace({ id: `p${i}`, popularity: (i % 5) + 1, lat: 35 + i / 100 }),
    );
    const request = makeRequest({ days: 2, mustSee: ['p3'] });
    const travel = (from: string, to: string) =>
      from === to ? 0 : 5 + (from.length + to.length);

    expect(solve(request, places, travel)).toEqual(
      solve(request, places, travel),
    );
  });

  it('gives the same result when the places arrive in a different order', () => {
    const places = Array.from({ length: 12 }, (_, i) =>
      makePlace({ id: `p${i}`, popularity: (i % 3) + 1 }),
    );
    const request = makeRequest({ days: 2 });

    const forward = solve(request, places, flatTravel(10));
    const backward = solve(request, [...places].reverse(), flatTravel(10));

    expect(backward).toEqual(forward);
  });
});
