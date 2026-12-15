import { describe, expect, it } from 'vitest';
import {
  itinerarySchema,
  openingHoursSchema,
  placeSchema,
  tripRequestSchema,
} from './schemas.js';

// Test fixtures: made-up values that only exist to exercise the schemas.
const weekOfNineToFive = Array.from({ length: 7 }, () => [
  { open: 540, close: 1020 },
]);

const validPlace = {
  id: 'osm-way-1',
  destinationSlug: 'tokyo',
  name: 'Test Shrine',
  nameJa: null,
  category: 'temple_shrine',
  lat: 35.7,
  lng: 139.7,
  visitMinutes: 45,
  costJpy: 500,
  popularity: 3,
  openingHours: weekOfNineToFive,
  hoursAreDefault: false,
};

const validRequest = {
  destinationSlug: 'tokyo',
  days: 3,
  startWeekday: 1,
  startMinute: 540,
  endMinute: 1080,
  interests: ['museum', 'park'],
  pace: 'normal',
  mustSee: ['osm-way-1'],
  lockedStops: [{ placeId: 'osm-way-1', day: 1 }],
};

const validItinerary = {
  days: [
    {
      day: 1,
      stops: [
        {
          placeId: 'osm-way-1',
          arriveMinute: 540,
          departMinute: 585,
          travelMinutesFromPrevious: 0,
        },
      ],
    },
  ],
  totalScore: 12.5,
  totalTravelMinutes: 0,
  dropped: [{ placeId: 'osm-way-2', reason: 'closed' }],
};

describe('placeSchema', () => {
  it('accepts a valid place', () => {
    expect(placeSchema.safeParse(validPlace).success).toBe(true);
  });

  it('accepts a place with a Japanese name', () => {
    const place = { ...validPlace, nameJa: 'テスト神社' };
    expect(placeSchema.safeParse(place).success).toBe(true);
  });

  it('rejects an unknown category', () => {
    const place = { ...validPlace, category: 'zoo' };
    expect(placeSchema.safeParse(place).success).toBe(false);
  });

  it('rejects popularity outside 1 to 5', () => {
    expect(
      placeSchema.safeParse({ ...validPlace, popularity: 0 }).success,
    ).toBe(false);
    expect(
      placeSchema.safeParse({ ...validPlace, popularity: 6 }).success,
    ).toBe(false);
  });

  it('rejects a popularity that is not a whole number', () => {
    expect(
      placeSchema.safeParse({ ...validPlace, popularity: 2.5 }).success,
    ).toBe(false);
  });

  it('rejects a latitude outside the valid range', () => {
    expect(placeSchema.safeParse({ ...validPlace, lat: 91 }).success).toBe(
      false,
    );
  });

  it('rejects an empty name', () => {
    expect(placeSchema.safeParse({ ...validPlace, name: '' }).success).toBe(
      false,
    );
  });
});

describe('openingHoursSchema', () => {
  it('accepts closed days as empty lists', () => {
    const hours = [[], ...weekOfNineToFive.slice(1)];
    expect(openingHoursSchema.safeParse(hours).success).toBe(true);
  });

  it('rejects fewer than seven days', () => {
    expect(
      openingHoursSchema.safeParse(weekOfNineToFive.slice(0, 6)).success,
    ).toBe(false);
  });

  it('rejects a time after 1440', () => {
    const hours = [[{ open: 0, close: 1441 }], ...weekOfNineToFive.slice(1)];
    expect(openingHoursSchema.safeParse(hours).success).toBe(false);
  });
});

describe('tripRequestSchema', () => {
  it('accepts a valid request', () => {
    expect(tripRequestSchema.safeParse(validRequest).success).toBe(true);
  });

  it('accepts an optional daily budget', () => {
    const request = { ...validRequest, budgetPerDayJpy: 10000 };
    expect(tripRequestSchema.safeParse(request).success).toBe(true);
  });

  it('rejects 0 days and 6 days', () => {
    expect(
      tripRequestSchema.safeParse({ ...validRequest, days: 0 }).success,
    ).toBe(false);
    expect(
      tripRequestSchema.safeParse({ ...validRequest, days: 6 }).success,
    ).toBe(false);
  });

  it('rejects an end time that is not after the start time', () => {
    const request = { ...validRequest, startMinute: 600, endMinute: 600 };
    expect(tripRequestSchema.safeParse(request).success).toBe(false);
  });

  it('rejects a start weekday outside 0 to 6', () => {
    expect(
      tripRequestSchema.safeParse({ ...validRequest, startWeekday: 7 }).success,
    ).toBe(false);
    expect(
      tripRequestSchema.safeParse({ ...validRequest, startWeekday: -1 })
        .success,
    ).toBe(false);
  });

  it('rejects a request without a start weekday', () => {
    const { startWeekday, ...withoutWeekday } = validRequest;
    expect(startWeekday).toBe(1);
    expect(tripRequestSchema.safeParse(withoutWeekday).success).toBe(false);
  });

  it('rejects an unknown pace', () => {
    const request = { ...validRequest, pace: 'fast' };
    expect(tripRequestSchema.safeParse(request).success).toBe(false);
  });

  it('rejects an unknown interest', () => {
    const request = { ...validRequest, interests: ['zoo'] };
    expect(tripRequestSchema.safeParse(request).success).toBe(false);
  });
});

describe('itinerarySchema', () => {
  it('accepts a valid itinerary', () => {
    expect(itinerarySchema.safeParse(validItinerary).success).toBe(true);
  });

  it('rejects negative travel time', () => {
    const itinerary = structuredClone(validItinerary);
    itinerary.days[0].stops[0].travelMinutesFromPrevious = -5;
    expect(itinerarySchema.safeParse(itinerary).success).toBe(false);
  });

  it('rejects an itinerary without the dropped list', () => {
    const { dropped, ...withoutDropped } = validItinerary;
    expect(dropped).toHaveLength(1);
    expect(itinerarySchema.safeParse(withoutDropped).success).toBe(false);
  });
});
