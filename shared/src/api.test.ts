import { describe, expect, it } from 'vitest';
import {
  itineraryIdParamsSchema,
  placesQuerySchema,
  reoptimizeRequestSchema,
  saveItineraryRequestSchema,
} from './api.js';

const request = {
  destinationSlug: 'kyoto',
  days: 1,
  startWeekday: 1,
  startMinute: 540,
  endMinute: 1080,
  interests: [],
  pace: 'normal',
  mustSee: [],
  lockedStops: [],
};
const itinerary = {
  days: [],
  totalScore: 0,
  totalTravelMinutes: 0,
  dropped: [],
};

describe('placesQuerySchema', () => {
  it('needs a destination and accepts an optional category', () => {
    expect(placesQuerySchema.safeParse({ destination: 'kyoto' }).success).toBe(
      true,
    );
    expect(
      placesQuerySchema.safeParse({ destination: 'kyoto', category: 'park' })
        .success,
    ).toBe(true);
    expect(placesQuerySchema.safeParse({}).success).toBe(false);
    expect(
      placesQuerySchema.safeParse({ destination: 'kyoto', category: 'casino' })
        .success,
    ).toBe(false);
  });
});

describe('saveItineraryRequestSchema', () => {
  it('accepts a body without a name', () => {
    expect(
      saveItineraryRequestSchema.safeParse({ request, itinerary }).success,
    ).toBe(true);
  });

  it('allows a name of 80 characters and rejects 81', () => {
    const withName = (name: string) =>
      saveItineraryRequestSchema.safeParse({ name, request, itinerary })
        .success;
    expect(withName('a'.repeat(80))).toBe(true);
    expect(withName('a'.repeat(81))).toBe(false);
  });

  it('rejects an empty name', () => {
    expect(
      saveItineraryRequestSchema.safeParse({ name: '  ', request, itinerary })
        .success,
    ).toBe(false);
  });
});

describe('reoptimizeRequestSchema', () => {
  it('needs the request, the itinerary and the locked ids', () => {
    const body = { request, itinerary, lockedPlaceIds: ['a'] };
    expect(reoptimizeRequestSchema.safeParse(body).success).toBe(true);
    expect(
      reoptimizeRequestSchema.safeParse({ request, itinerary }).success,
    ).toBe(false);
  });
});

describe('itineraryIdParamsSchema', () => {
  it('accepts a UUID and rejects other text', () => {
    const id = '6f1c2a52-8f0e-4c8b-9a53-2d7c1e9b4a10';
    expect(itineraryIdParamsSchema.safeParse({ id }).success).toBe(true);
    expect(itineraryIdParamsSchema.safeParse({ id: 'abc' }).success).toBe(
      false,
    );
  });
});
