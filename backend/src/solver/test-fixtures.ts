import type { OpeningHours, Place, TripRequest } from '@ryokougo/shared';

// Test fixtures: made-up places and requests, not real data.

export function weekOpen(
  open: number,
  close: number,
  closedDays: number[] = [],
): OpeningHours {
  return [0, 1, 2, 3, 4, 5, 6].map((day) =>
    closedDays.includes(day) ? [] : [{ open, close }],
  );
}

export function makePlace(overrides: Partial<Place> & { id: string }): Place {
  return {
    destinationSlug: 'test',
    name: overrides.id,
    nameJa: null,
    category: 'landmark',
    lat: 35,
    lng: 135,
    visitMinutes: 60,
    costJpy: 0,
    popularity: 3,
    openingHours: weekOpen(0, 1440),
    hoursAreDefault: false,
    ...overrides,
  };
}

// Day 1 is a Monday (weekday 1). The day runs 09:00 to 18:00.
export function makeRequest(overrides: Partial<TripRequest> = {}): TripRequest {
  return {
    destinationSlug: 'test',
    days: 1,
    startWeekday: 1,
    startMinute: 540,
    endMinute: 1080,
    interests: [],
    pace: 'normal',
    mustSee: [],
    lockedStops: [],
    ...overrides,
  };
}

// A fake travel lookup: every move between two different places takes the same time.
export function flatTravel(minutes: number) {
  return (fromId: string, toId: string) => (fromId === toId ? 0 : minutes);
}
