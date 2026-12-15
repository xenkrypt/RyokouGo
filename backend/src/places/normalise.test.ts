import { describe, expect, it } from 'vitest';
import { normaliseElement } from './normalise.js';
import type { OsmElement } from './osm-element.js';

// Test fixtures: tiny made-up OSM elements, not real data.
function node(tags: Record<string, string>): OsmElement {
  return { type: 'node', id: 1, lat: 35.7, lon: 139.7, tags };
}

function normalised(element: OsmElement) {
  const result = normaliseElement(element, 'tokyo');
  if ('dropReason' in result) {
    throw new Error(`dropped: ${result.dropReason}`);
  }
  return result;
}

describe('normaliseElement', () => {
  it('prefers the English name and keeps the Japanese name', () => {
    const { found } = normalised(
      node({
        tourism: 'museum',
        name: 'Local',
        'name:en': 'English',
        'name:ja': 'Nihongo',
      }),
    );
    expect(found.place.name).toBe('English');
    expect(found.place.nameJa).toBe('Nihongo');
    expect(found.hasEnglishName).toBe(true);
  });

  it('falls back to the plain name when there is no English name', () => {
    const { found } = normalised(node({ tourism: 'museum', name: 'Local' }));
    expect(found.place.name).toBe('Local');
    expect(found.place.nameJa).toBeNull();
    expect(found.hasEnglishName).toBe(false);
  });

  it('drops a place with no name', () => {
    const result = normaliseElement(node({ tourism: 'museum' }), 'tokyo');
    expect(result).toEqual({ dropReason: 'no_name' });
  });

  it('drops a place that matches no category', () => {
    const result = normaliseElement(
      node({ name: 'Shop', shop: 'convenience' }),
      'tokyo',
    );
    expect(result).toEqual({ dropReason: 'no_category' });
  });

  it('drops a place without coordinates', () => {
    const element: OsmElement = {
      type: 'way',
      id: 2,
      tags: { name: 'Park', leisure: 'park' },
    };
    expect(normaliseElement(element, 'tokyo')).toEqual({
      dropReason: 'no_coordinates',
    });
  });

  it('uses the center of a way', () => {
    const element: OsmElement = {
      type: 'way',
      id: 2,
      center: { lat: 35.1, lon: 135.7 },
      tags: { name: 'Park', leisure: 'park' },
    };
    const { found } = normalised(element);
    expect(found.place.lat).toBe(35.1);
    expect(found.place.lng).toBe(135.7);
    expect(found.osmType).toBe('way');
    expect(found.place.id).toBe('osm-way-2');
  });

  it('drops a place that fails schema validation and says why', () => {
    const element = { ...node({ name: 'Park', leisure: 'park' }), lat: 123 };
    const result = normaliseElement(element, 'tokyo');
    expect(result).toMatchObject({ dropReason: 'invalid' });
  });

  it('uses the category defaults when there is no opening_hours tag', () => {
    const { found, unparsedHours } = normalised(
      node({ name: 'Museum', tourism: 'museum' }),
    );
    expect(found.place.hoursAreDefault).toBe(true);
    expect(found.place.visitMinutes).toBe(90);
    expect(found.place.costJpy).toBe(1000);
    expect(found.place.openingHours[1]).toEqual([]);
    expect(unparsedHours).toBeNull();
  });

  it('uses real hours when the tag can be parsed', () => {
    const { found } = normalised(
      node({
        name: 'Park',
        leisure: 'park',
        opening_hours: 'Mo-Su 08:00-18:00',
      }),
    );
    expect(found.place.hoursAreDefault).toBe(false);
    expect(found.place.openingHours[0]).toEqual([{ open: 480, close: 1080 }]);
  });

  it('falls back to defaults and reports a tag it cannot parse', () => {
    const { found, unparsedHours } = normalised(
      node({ name: 'Park', leisure: 'park', opening_hours: 'sunrise-sunset' }),
    );
    expect(found.place.hoursAreDefault).toBe(true);
    expect(unparsedHours).toBe('sunrise-sunset');
  });
});
