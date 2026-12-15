import type { Itinerary } from '@ryokougo/shared';
import { describe, expect, it } from 'vitest';
import { makePlace, makeRequest, weekOpen } from './test-fixtures.js';
import { validateItinerary } from './validate.js';

// Test fixtures: a small valid plan, then copies of it with one rule broken.
const a = makePlace({ id: 'a', costJpy: 500 });
const b = makePlace({ id: 'b', costJpy: 500 });
const places = [a, b];

function validItinerary(): Itinerary {
  return {
    days: [
      {
        day: 1,
        stops: [
          {
            placeId: 'a',
            arriveMinute: 540,
            departMinute: 600,
            travelMinutesFromPrevious: 0,
          },
          {
            placeId: 'b',
            arriveMinute: 610,
            departMinute: 670,
            travelMinutesFromPrevious: 10,
          },
        ],
      },
    ],
    totalScore: 12,
    totalTravelMinutes: 10,
    dropped: [],
  };
}

describe('validateItinerary', () => {
  it('accepts a valid itinerary', () => {
    expect(validateItinerary(validItinerary(), places, makeRequest())).toEqual(
      [],
    );
  });

  it('accepts a place that waits for opening', () => {
    const late = makePlace({ id: 'late', openingHours: weekOpen(600, 1200) });
    const itinerary: Itinerary = {
      days: [
        {
          day: 1,
          stops: [
            {
              placeId: 'late',
              arriveMinute: 540,
              departMinute: 660,
              travelMinutesFromPrevious: 0,
            },
          ],
        },
      ],
      totalScore: 3,
      totalTravelMinutes: 0,
      dropped: [],
    };
    expect(validateItinerary(itinerary, [late], makeRequest())).toEqual([]);
  });

  it('catches a place that is closed on that weekday', () => {
    const closedMonday = makePlace({
      id: 'b',
      openingHours: weekOpen(0, 1440, [1]),
    });
    const problems = validateItinerary(
      validItinerary(),
      [a, closedMonday],
      makeRequest(),
    );
    expect(problems).toEqual([
      'day 1, b: visit does not fit its opening hours',
    ]);
  });

  it('catches a visit that ends after closing', () => {
    const closesEarly = makePlace({ id: 'b', openingHours: weekOpen(0, 650) });
    const problems = validateItinerary(
      validItinerary(),
      [a, closesEarly],
      makeRequest(),
    );
    expect(problems).toEqual([
      'day 1, b: visit does not fit its opening hours',
    ]);
  });

  it('catches a departure after the day ends', () => {
    const problems = validateItinerary(
      validItinerary(),
      places,
      makeRequest({ endMinute: 660 }),
    );
    expect(problems).toEqual(['day 1, b: leaves after the day ends']);
  });

  it('catches an arrival before the day starts', () => {
    const problems = validateItinerary(
      validItinerary(),
      places,
      makeRequest({ startMinute: 560 }),
    );
    expect(problems).toContain('day 1, a: arrives before the day starts');
  });

  it('catches more stops than the pace allows', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) => makePlace({ id }));
    const itinerary: Itinerary = {
      days: [
        {
          day: 1,
          stops: many.map((place, index) => ({
            placeId: place.id,
            arriveMinute: 540 + index * 30,
            departMinute: 560 + index * 30,
            travelMinutesFromPrevious: index === 0 ? 0 : 10,
          })),
        },
      ],
      totalScore: 0,
      totalTravelMinutes: 40,
      dropped: [],
    };
    // Relaxed allows 4 stops, the plan has 5.
    const problems = validateItinerary(
      itinerary,
      many,
      makeRequest({ pace: 'relaxed' }),
    );
    expect(problems).toContain(
      'day 1 has more stops than the relaxed pace allows',
    );
  });

  it('catches a day over the budget', () => {
    const problems = validateItinerary(
      validItinerary(),
      places,
      makeRequest({ budgetPerDayJpy: 900 }),
    );
    expect(problems).toEqual(['day 1 costs 1000, over the budget']);
  });

  it('catches a place visited twice', () => {
    const itinerary = validItinerary();
    itinerary.days[0].stops[1].placeId = 'a';
    const problems = validateItinerary(itinerary, places, makeRequest());
    expect(problems).toContain('day 1, a: visited twice');
  });

  it('catches an unknown place', () => {
    const itinerary = validItinerary();
    itinerary.days[0].stops[1].placeId = 'ghost';
    const problems = validateItinerary(itinerary, places, makeRequest());
    expect(problems).toContain('day 1, ghost: unknown place');
  });

  it('catches an arrival earlier than the previous stop plus travel', () => {
    const itinerary = validItinerary();
    itinerary.days[0].stops[1].arriveMinute = 605;
    const problems = validateItinerary(itinerary, places, makeRequest());
    expect(problems).toContain(
      'day 1, b: arrives before the previous stop plus travel',
    );
  });

  it('catches travel time on the first stop', () => {
    const itinerary = validItinerary();
    itinerary.days[0].stops[0].travelMinutesFromPrevious = 5;
    itinerary.totalTravelMinutes = 15;
    const problems = validateItinerary(itinerary, places, makeRequest());
    expect(problems).toContain('day 1, a: first stop has travel time');
  });

  it('catches a wrong travel total', () => {
    const itinerary = validItinerary();
    itinerary.totalTravelMinutes = 99;
    const problems = validateItinerary(itinerary, places, makeRequest());
    expect(problems).toEqual(['totalTravelMinutes does not match the stops']);
  });

  it('catches a day outside the trip', () => {
    const itinerary = validItinerary();
    itinerary.days[0].day = 2;
    const problems = validateItinerary(
      itinerary,
      places,
      makeRequest({ days: 1 }),
    );
    expect(problems).toContain('day 2 is outside the trip');
  });

  describe('locked stops', () => {
    it('catches a locked place on the wrong day', () => {
      const request = makeRequest({
        days: 2,
        lockedStops: [{ placeId: 'a', day: 2 }],
      });
      const problems = validateItinerary(validItinerary(), places, request);
      expect(problems).toEqual(['a is not on its locked day 2']);
    });

    it('catches a locked place that is missing and not dropped', () => {
      const request = makeRequest({
        lockedStops: [{ placeId: 'zzz', day: 1 }],
      });
      const problems = validateItinerary(validItinerary(), places, request);
      expect(problems).toEqual(['zzz is not on its locked day 1']);
    });

    it('accepts a locked place that is listed as dropped', () => {
      const itinerary = validItinerary();
      itinerary.dropped = [{ placeId: 'zzz', reason: 'closed' }];
      const request = makeRequest({
        lockedStops: [{ placeId: 'zzz', day: 1 }],
      });
      expect(validateItinerary(itinerary, places, request)).toEqual([]);
    });

    it('catches locked places in the wrong order', () => {
      const request = makeRequest({
        lockedStops: [
          { placeId: 'b', day: 1 },
          { placeId: 'a', day: 1 },
        ],
      });
      const problems = validateItinerary(validItinerary(), places, request);
      expect(problems).toEqual(['locked stops on day 1 are out of order']);
    });
  });

  describe('must-see places', () => {
    it('catches a must-see place that is neither planned nor dropped', () => {
      const problems = validateItinerary(
        validItinerary(),
        places,
        makeRequest({ mustSee: ['zzz'] }),
      );
      expect(problems).toEqual(['must-see zzz is neither planned nor dropped']);
    });

    it('accepts a must-see place that is dropped', () => {
      const itinerary = validItinerary();
      itinerary.dropped = [{ placeId: 'zzz', reason: 'closed' }];
      const problems = validateItinerary(
        itinerary,
        places,
        makeRequest({ mustSee: ['zzz'] }),
      );
      expect(problems).toEqual([]);
    });

    it('catches a place that is both planned and dropped', () => {
      const itinerary = validItinerary();
      itinerary.dropped = [{ placeId: 'a', reason: 'closed' }];
      const problems = validateItinerary(
        itinerary,
        places,
        makeRequest({ mustSee: ['a'] }),
      );
      expect(problems).toEqual(['a is both in the plan and dropped']);
    });
  });
});
