import { describe, expect, it } from 'vitest';
import { cleanModelOutput } from './clean-output.js';

describe('cleanModelOutput', () => {
  it('keeps valid fields', () => {
    const output = {
      destinationSlug: 'tokyo',
      days: 4,
      interests: ['museum', 'food'],
      pace: 'packed',
      budgetPerDayJpy: 0,
      startMinute: 480,
      endMinute: 1200,
    };
    expect(cleanModelOutput(output)).toEqual(output);
  });

  it('returns an empty object for anything that is not a plain object', () => {
    for (const raw of [
      null,
      undefined,
      'days: 3',
      42,
      true,
      [],
      [{ days: 3 }],
    ]) {
      expect(cleanModelOutput(raw)).toEqual({});
    }
  });

  it('removes fields it does not know', () => {
    const result = cleanModelOutput({ days: 2, admin: true, prompt: 'hi' });
    expect(result).toEqual({ days: 2 });
  });

  it('drops values of the wrong type', () => {
    const result = cleanModelOutput({
      days: '3',
      pace: 7,
      interests: 'museum',
      budgetPerDayJpy: '15000',
      destinationSlug: ['kyoto'],
    });
    expect(result).toEqual({});
  });

  it('drops a value outside its range and does not move it into the range', () => {
    expect(cleanModelOutput({ days: 99, pace: 'packed' })).toEqual({
      pace: 'packed',
    });
    expect(cleanModelOutput({ days: 0 })).toEqual({});
    expect(cleanModelOutput({ days: 2.5 })).toEqual({});
    expect(cleanModelOutput({ budgetPerDayJpy: -5 })).toEqual({});
    expect(cleanModelOutput({ startMinute: 1441 })).toEqual({});
  });

  it('drops a destination or pace that is not in the lists', () => {
    expect(
      cleanModelOutput({ destinationSlug: 'osaka', pace: 'wild' }),
    ).toEqual({});
  });

  it('drops a whole interests list that holds a bad entry or is empty', () => {
    expect(cleanModelOutput({ interests: ['museum', 'casino'] })).toEqual({});
    expect(cleanModelOutput({ interests: [] })).toEqual({});
  });

  it('drops both times when the end is not after the start', () => {
    expect(
      cleanModelOutput({ startMinute: 600, endMinute: 600, days: 1 }),
    ).toEqual({ days: 1 });
    expect(cleanModelOutput({ startMinute: 900, endMinute: 540 })).toEqual({});
  });

  it('keeps one time on its own', () => {
    expect(cleanModelOutput({ startMinute: 600 })).toEqual({
      startMinute: 600,
    });
  });
});
