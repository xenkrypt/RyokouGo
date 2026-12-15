import { describe, expect, it } from 'vitest';
import { makePlace } from '../solver/test-fixtures.js';
import {
  estimateTravelMinutes,
  toWholeMinutes,
  transitMinutes,
  walkMinutes,
} from './estimate.js';

// One kilometer of latitude, so that a latitude gap converts to a known distance.
const DEGREES_PER_KM = 1 / ((6371 * Math.PI) / 180);

function placeKmNorth(id: string, km: number) {
  return makePlace({ id, lat: 35 + km * DEGREES_PER_KM, lng: 135 });
}

const origin = makePlace({ id: 'origin', lat: 35, lng: 135 });

describe('walkMinutes and transitMinutes', () => {
  it('walks 4.5 km in 78 minutes', () => {
    // 4.5 km * 1.3 detour / 4.5 km/h * 60 = 78.
    expect(walkMinutes(4.5)).toBeCloseTo(78, 9);
  });

  it('rides transit for 20 km in 86 minutes', () => {
    // 20 km * 1.3 / 20 km/h * 60 = 78, plus 8 minutes overhead.
    expect(transitMinutes(20)).toBeCloseTo(86, 9);
  });
});

describe('estimateTravelMinutes', () => {
  it('is zero from a place to itself', () => {
    expect(estimateTravelMinutes(origin, origin)).toBe(0);
  });

  it('is at least one minute between two different places at the same spot', () => {
    const twin = makePlace({ id: 'twin', lat: 35, lng: 135 });
    expect(estimateTravelMinutes(origin, twin)).toBe(1);
  });

  it('walks a very short distance', () => {
    // 0.1 km: walking 1.73 minutes beats transit at 8.39. Rounded up: 2.
    expect(estimateTravelMinutes(origin, placeKmNorth('near', 0.1))).toBe(2);
  });

  it('takes transit when it beats walking', () => {
    // 1 km: walking 17.33 minutes, transit 3.9 + 8 = 11.9. Rounded up: 12.
    expect(estimateTravelMinutes(origin, placeKmNorth('one', 1))).toBe(12);
  });

  it('uses transit for a medium distance', () => {
    // 3 km: walking 52, transit 11.7 + 8 = 19.7. Rounded up: 20.
    expect(estimateTravelMinutes(origin, placeKmNorth('three', 3))).toBe(20);
  });

  it('uses transit for a longer distance', () => {
    // 5 km: transit 19.5 + 8 = 27.5. Rounded up: 28.
    expect(estimateTravelMinutes(origin, placeKmNorth('five', 5))).toBe(28);
  });
});

describe('toWholeMinutes', () => {
  it('rounds up and never goes below one', () => {
    expect(toWholeMinutes(0)).toBe(1);
    expect(toWholeMinutes(0.2)).toBe(1);
    expect(toWholeMinutes(10)).toBe(10);
    expect(toWholeMinutes(10.01)).toBe(11);
  });
});
