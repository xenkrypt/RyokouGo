import { describe, expect, it } from 'vitest';
import { formatMinutes, parseTime, weekdayName, weekdayOfDay } from './time';

describe('formatMinutes', () => {
  it('pads hours and minutes to two digits', () => {
    expect(formatMinutes(0)).toBe('00:00');
    expect(formatMinutes(1)).toBe('00:01');
    expect(formatMinutes(59)).toBe('00:59');
    expect(formatMinutes(60)).toBe('01:00');
    expect(formatMinutes(540)).toBe('09:00');
    expect(formatMinutes(1439)).toBe('23:59');
  });

  it('shows the end of the day as 24:00', () => {
    expect(formatMinutes(1440)).toBe('24:00');
  });
});

describe('parseTime', () => {
  it('reads valid times', () => {
    expect(parseTime('00:00')).toBe(0);
    expect(parseTime('09:30')).toBe(570);
    expect(parseTime('9:05')).toBe(545);
    expect(parseTime('23:59')).toBe(1439);
    expect(parseTime('24:00')).toBe(1440);
  });

  it('rejects text that is not a time', () => {
    expect(parseTime('')).toBeNull();
    expect(parseTime('abc')).toBeNull();
    expect(parseTime('12:60')).toBeNull();
    expect(parseTime('24:01')).toBeNull();
    expect(parseTime('25:00')).toBeNull();
    expect(parseTime('1230')).toBeNull();
  });

  it('gives back every minute of the day that formatMinutes wrote', () => {
    for (let minutes = 0; minutes <= 1440; minutes++) {
      expect(parseTime(formatMinutes(minutes))).toBe(minutes);
    }
  });
});

describe('weekdays', () => {
  it('numbers Sunday as 0 like the shared schema', () => {
    expect(weekdayName(0)).toBe('Sunday');
    expect(weekdayName(6)).toBe('Saturday');
  });

  it('moves on one weekday per trip day and wraps after Saturday', () => {
    expect(weekdayOfDay(1, 1)).toBe(1);
    expect(weekdayOfDay(6, 2)).toBe(0);
    expect(weekdayOfDay(3, 5)).toBe(0);
  });
});
