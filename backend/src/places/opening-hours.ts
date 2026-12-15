import type { OpeningHours, TimeRange } from '@ryokougo/shared';

// Index is the weekday number used in OpeningHours (0 = Sunday).
const dayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const allDays = [0, 1, 2, 3, 4, 5, 6];

// Reads the common OSM opening_hours patterns. Returns null for anything else
// (public holidays, sunrise/sunset, months, "09:00+", comments), so the caller
// can fall back to the category default.
export function parseOpeningHours(
  value: string | undefined,
): OpeningHours | null {
  if (!value) return null;

  const text = value.trim();
  if (text === '24/7') {
    return allDays.map(() => [{ open: 0, close: 1440 }]);
  }

  const week: OpeningHours = allDays.map(() => []);
  for (const part of text.split(';')) {
    const rule = part.trim();
    if (rule === '') continue;

    const parsed = parseRule(rule);
    if (!parsed) return null;
    // A later rule replaces the earlier hours of the days it names.
    for (const day of parsed.days) {
      week[day] = parsed.ranges;
    }
  }

  const opensOnSomeDay = week.some((ranges) => ranges.length > 0);
  return opensOnSomeDay ? week : null;
}

function parseRule(
  rule: string,
): { days: number[]; ranges: TimeRange[] } | null {
  const match = rule.match(/^(?:(.+?)\s+)?(\d.*|off|closed)$/i);
  if (!match) return null;

  const [, dayText, timeText] = match;

  const days = dayText ? parseDays(dayText) : allDays;
  if (!days) return null;

  if (/^(off|closed)$/i.test(timeText)) {
    return { days, ranges: [] };
  }

  const ranges = parseTimes(timeText);
  if (!ranges) return null;
  return { days, ranges };
}

function parseDays(text: string): number[] | null {
  const days: number[] = [];
  for (const item of text.split(',')) {
    const parts = item.trim().split('-');
    if (parts.length > 2) return null;

    const [first, last] = parts;
    const start = dayNames.indexOf(first);
    const end = last === undefined ? start : dayNames.indexOf(last);
    if (start === -1 || end === -1) return null;

    // "Sa-Mo" wraps around the end of the week.
    for (let day = start; ; day = (day + 1) % 7) {
      days.push(day);
      if (day === end) break;
    }
  }
  return days;
}

function parseTimes(text: string): TimeRange[] | null {
  const ranges: TimeRange[] = [];
  for (const item of text.split(',')) {
    const match = item.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
    if (!match) return null;

    const open = toMinutes(match[1], match[2]);
    let close = toMinutes(match[3], match[4]);
    if (open === null || close === null || close === open) return null;

    // Simplification: a range that passes midnight (18:00-02:00) is cut off at
    // midnight. The hours after midnight are not carried over to the next day.
    if (close < open) close = 1440;

    ranges.push({ open, close });
  }
  return ranges;
}

function toMinutes(hours: string, minutes: string): number | null {
  const total = Number(hours) * 60 + Number(minutes);
  if (Number(minutes) > 59 || total > 1440) return null;
  return total;
}
