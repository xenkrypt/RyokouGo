import { describe, expect, it } from 'vitest';
import { parseOpeningHours } from './opening-hours.js';

const nineToFive = [{ open: 540, close: 1020 }];

describe('parseOpeningHours', () => {
  it('reads 24/7', () => {
    const hours = parseOpeningHours('24/7');
    expect(hours).toHaveLength(7);
    for (const day of hours ?? []) {
      expect(day).toEqual([{ open: 0, close: 1440 }]);
    }
  });

  it('reads a range of days', () => {
    const hours = parseOpeningHours('Mo-Fr 09:00-17:00');
    expect(hours?.[0]).toEqual([]);
    expect(hours?.[1]).toEqual(nineToFive);
    expect(hours?.[5]).toEqual(nineToFive);
    expect(hours?.[6]).toEqual([]);
  });

  it('reads Mo-Su as every day', () => {
    const hours = parseOpeningHours('Mo-Su 09:00-17:00');
    expect(hours?.every((day) => day.length === 1)).toBe(true);
  });

  it('reads a list of days', () => {
    const hours = parseOpeningHours('Mo,We,Fr 09:00-17:00');
    expect(hours?.map((day) => day.length)).toEqual([0, 1, 0, 1, 0, 1, 0]);
  });

  it('reads a range that wraps around the week', () => {
    const hours = parseOpeningHours('Sa-Mo 09:00-17:00');
    expect(hours?.map((day) => day.length)).toEqual([1, 1, 0, 0, 0, 0, 1]);
  });

  it('reads several time ranges in one day', () => {
    const hours = parseOpeningHours('Mo-Fr 09:00-12:00,13:00-17:00');
    expect(hours?.[1]).toEqual([
      { open: 540, close: 720 },
      { open: 780, close: 1020 },
    ]);
  });

  it('allows a space after the comma between time ranges', () => {
    const hours = parseOpeningHours('Mo-Fr 09:00-12:00, 13:00-17:00');
    expect(hours?.[1]).toHaveLength(2);
  });

  it('reads rules separated by semicolons', () => {
    const hours = parseOpeningHours(
      'Mo-Fr 09:00-17:00; Sa 10:00-14:00; Su off',
    );
    expect(hours?.[1]).toEqual(nineToFive);
    expect(hours?.[6]).toEqual([{ open: 600, close: 840 }]);
    expect(hours?.[0]).toEqual([]);
  });

  it('lets a later rule replace an earlier one', () => {
    const hours = parseOpeningHours('Mo-Su 09:00-17:00; We off');
    expect(hours?.[3]).toEqual([]);
    expect(hours?.[2]).toEqual(nineToFive);
  });

  it('treats times without days as every day', () => {
    const hours = parseOpeningHours('09:00-17:00');
    expect(hours?.every((day) => day.length === 1)).toBe(true);
  });

  it('accepts a trailing semicolon', () => {
    expect(parseOpeningHours('Mo-Su 09:00-17:00;')).not.toBeNull();
  });

  it('reads 24:00 as minute 1440', () => {
    const hours = parseOpeningHours('Mo-Su 00:00-24:00');
    expect(hours?.[0]).toEqual([{ open: 0, close: 1440 }]);
  });

  it('cuts a range that passes midnight at 1440', () => {
    const hours = parseOpeningHours('Mo-Su 18:00-02:00');
    expect(hours?.[0]).toEqual([{ open: 1080, close: 1440 }]);
  });

  describe('values it cannot parse', () => {
    const unsupported = [
      ['a missing value', undefined],
      ['an empty value', ''],
      ['public holiday rules', 'Mo-Fr 09:00-17:00; PH off'],
      ['sunrise and sunset', 'sunrise-sunset'],
      ['an open end time', 'Mo-Fr 09:00+'],
      ['month names', 'Jan-Mar 09:00-17:00'],
      ['free text', 'by appointment'],
      ['a value that is only "off"', 'off'],
      ['an impossible time', 'Mo-Fr 25:00-26:00'],
      ['a range with the same start and end', 'Mo-Fr 09:00-09:00'],
      ['an unknown day name', 'Xx 09:00-17:00'],
    ] as const;

    it.each(unsupported)('returns null for %s', (_label, value) => {
      expect(parseOpeningHours(value)).toBeNull();
    });
  });
});
