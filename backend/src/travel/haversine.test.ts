import { describe, expect, it } from 'vitest';
import { distanceKm } from './haversine.js';

// Reference for the long distance: the spherical law of cosines, a different
// formula from the haversine one, on a sphere with the same radius.
function lawOfCosinesKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const cosine =
    Math.sin(radians(a.lat)) * Math.sin(radians(b.lat)) +
    Math.cos(radians(a.lat)) *
      Math.cos(radians(b.lat)) *
      Math.cos(radians(b.lng - a.lng));
  return 6371 * Math.acos(cosine);
}

describe('distanceKm', () => {
  it('is zero for the same point', () => {
    expect(
      distanceKm({ lat: 35.68, lng: 139.77 }, { lat: 35.68, lng: 139.77 }),
    ).toBe(0);
  });

  it('gives one degree of latitude as radius times pi over 180', () => {
    // 6371 * pi / 180 is about 111.195 km, worked out from the circumference.
    const expected = (6371 * Math.PI) / 180;
    expect(distanceKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(
      expected,
      3,
    );
  });

  it('is the same in both directions', () => {
    const tokyo = { lat: 35.681236, lng: 139.767125 };
    const kyoto = { lat: 34.985849, lng: 135.758767 };
    expect(distanceKm(tokyo, kyoto)).toBeCloseTo(distanceKm(kyoto, tokyo), 9);
  });

  it('measures Tokyo Station to Kyoto Station', () => {
    const tokyo = { lat: 35.681236, lng: 139.767125 };
    const kyoto = { lat: 34.985849, lng: 135.758767 };

    const distance = distanceKm(tokyo, kyoto);

    expect(distance).toBeCloseTo(lawOfCosinesKm(tokyo, kyoto), 2);
    // About 372 km by this formula. Roads and rails are longer than that.
    expect(distance).toBeGreaterThan(365);
    expect(distance).toBeLessThan(375);
  });
});
