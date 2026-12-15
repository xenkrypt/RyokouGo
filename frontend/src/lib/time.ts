// Same numbering as the shared schema: 0 is Sunday.
const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function weekdayName(weekday: number): string {
  return WEEKDAY_NAMES[weekday];
}

// Weekday of a trip day, where day 1 falls on startWeekday.
export function weekdayOfDay(startWeekday: number, day: number): number {
  return (startWeekday + day - 1) % 7;
}

// 1440 is shown as 24:00, the end of the day.
export function formatMinutes(minutes: number): string {
  const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
  const rest = String(minutes % 60).padStart(2, '0');
  return `${hours}:${rest}`;
}

// Reads "HH:MM" into minutes since midnight. Returns null for anything else.
export function parseTime(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!match) return null;

  const minutes = Number(match[1]) * 60 + Number(match[2]);
  if (Number(match[2]) > 59 || minutes > 1440) return null;
  return minutes;
}
