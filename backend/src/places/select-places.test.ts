import type { Category } from '@ryokougo/shared';
import { describe, expect, it } from 'vitest';
import type { FoundPlace } from './places-provider.js';
import {
  capPerCategory,
  MAX_PER_CATEGORY,
  removeDuplicates,
  sortStrongestFirst,
} from './select-places.js';

// Test fixtures: made-up places, not real data.
function fixture(overrides: {
  id: string;
  name?: string;
  category?: Category;
  lat?: number;
  lng?: number;
  popularity?: number;
  hoursAreDefault?: boolean;
  hasEnglishName?: boolean;
}): FoundPlace {
  return {
    hasEnglishName: overrides.hasEnglishName ?? false,
    source: 'osm',
    osmType: 'node',
    osmId: 1,
    place: {
      id: overrides.id,
      destinationSlug: 'tokyo',
      name: overrides.name ?? overrides.id,
      nameJa: null,
      category: overrides.category ?? 'park',
      lat: overrides.lat ?? 35.7,
      lng: overrides.lng ?? 139.7,
      visitMinutes: 60,
      costJpy: 0,
      popularity: overrides.popularity ?? 1,
      openingHours: [[], [], [], [], [], [], []],
      hoursAreDefault: overrides.hoursAreDefault ?? true,
    },
  };
}

describe('sortStrongestFirst', () => {
  it('sorts by popularity, then English name, then real hours, then id', () => {
    const sorted = sortStrongestFirst([
      fixture({ id: 'b', popularity: 1 }),
      fixture({ id: 'a', popularity: 1, hoursAreDefault: false }),
      fixture({ id: 'c', popularity: 3 }),
      fixture({ id: 'd', popularity: 1 }),
      fixture({ id: 'e', popularity: 1, hasEnglishName: true }),
    ]);
    expect(sorted.map((item) => item.place.id)).toEqual([
      'c',
      'e',
      'a',
      'b',
      'd',
    ]);
  });
});

describe('removeDuplicates', () => {
  it('removes the same name within 100 meters and keeps the first one', () => {
    // 0.0004 degrees of latitude is about 44 meters.
    const result = removeDuplicates([
      fixture({ id: 'first', name: 'Garden' }),
      fixture({ id: 'second', name: 'garden', lat: 35.7004 }),
    ]);
    expect(result.kept.map((item) => item.place.id)).toEqual(['first']);
    expect(result.removed).toBe(1);
  });

  it('keeps the same name when the places are far apart', () => {
    // 0.01 degrees of latitude is about 1.1 kilometers.
    const result = removeDuplicates([
      fixture({ id: 'first', name: 'Garden' }),
      fixture({ id: 'second', name: 'Garden', lat: 35.71 }),
    ]);
    expect(result.kept).toHaveLength(2);
  });

  it('keeps different names that are close together', () => {
    const result = removeDuplicates([
      fixture({ id: 'first', name: 'Garden' }),
      fixture({ id: 'second', name: 'Park', lat: 35.7004 }),
    ]);
    expect(result.kept).toHaveLength(2);
  });
});

describe('capPerCategory', () => {
  it('keeps the first 40 of each category and counts the rest as removed', () => {
    const parks = Array.from({ length: 45 }, (_, i) =>
      fixture({ id: `park-${i}`, category: 'park' }),
    );
    const museums = Array.from({ length: 3 }, (_, i) =>
      fixture({ id: `museum-${i}`, category: 'museum' }),
    );

    const result = capPerCategory([...parks, ...museums]);

    expect(MAX_PER_CATEGORY).toBe(40);
    expect(result.removed).toBe(5);
    expect(result.kept).toHaveLength(43);
    expect(result.kept.some((item) => item.place.id === 'park-39')).toBe(true);
    expect(result.kept.some((item) => item.place.id === 'park-40')).toBe(false);
  });
});
