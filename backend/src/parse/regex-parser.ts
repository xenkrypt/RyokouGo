import type { Category, ParsedConstraints } from '@ryokougo/shared';

// Finds trip settings in plain text with fixed patterns. It only reports what
// the text clearly says. Anything unclear is left out, never guessed.

const MINUTES_PER_HOUR = 60;

const CATEGORY_WORDS: [Category, RegExp][] = [
  ['temple_shrine', /\b(temples?|shrines?)\b/],
  ['museum', /\bmuseums?\b/],
  ['park', /\b(parks?|gardens?)\b/],
  ['food', /\b(food|eat|eating|restaurants?)\b/],
  ['shopping', /\bshopping\b/],
  ['landmark', /\b(castles?|landmarks?)\b/],
];

function findDays(text: string): number | undefined {
  const match = /\b(\d{1,3})\s*-?\s*days?\b/.exec(text);
  if (!match) return undefined;
  const days = Number(match[1]);
  // A trip of 9 days is not turned into 5. The field is left out instead.
  return days >= 1 && days <= 5 ? days : undefined;
}

function findPace(text: string): 'relaxed' | 'packed' | undefined {
  const relaxed = /\b(relaxed|relaxing|chill|easy|slow)\b/.test(text);
  const packed = /\b(packed|busy)\b/.test(text);
  // Both words in one sentence means the text does not say which one it wants.
  if (relaxed === packed) return undefined;
  return relaxed ? 'relaxed' : 'packed';
}

function findInterests(text: string): Category[] | undefined {
  const found = CATEGORY_WORDS.filter(([, pattern]) => pattern.test(text)).map(
    ([category]) => category,
  );
  return found.length > 0 ? found : undefined;
}

function findDestination(text: string): 'tokyo' | 'kyoto' | undefined {
  const tokyo = /\btokyo\b/.test(text);
  const kyoto = /\bkyoto\b/.test(text);
  // A trip has one destination, so a text naming both is left to the user.
  if (tokyo === kyoto) return undefined;
  return tokyo ? 'tokyo' : 'kyoto';
}

function toNumber(digits: string, thousands: string | undefined): number {
  const value = Number(digits.replaceAll(',', ''));
  return thousands ? value * 1000 : value;
}

function findBudget(text: string): number | undefined {
  // Digits with optional thousands commas, like 15000 or 15,000.
  const amount = String.raw`(\d+(?:,\d{3})*)`;
  const withSymbol = new RegExp(String.raw`[¥￥]\s*${amount}\s*(k)?\b`).exec(
    text,
  );
  const withWord = new RegExp(
    String.raw`\b${amount}\s*(k)?\s*(?:yen|jpy)\b`,
  ).exec(text);
  const match = withSymbol ?? withWord;
  if (!match) return undefined;

  const budget = toNumber(match[1], match[2]);
  return Number.isSafeInteger(budget) ? budget : undefined;
}

// "12am" is midnight and "12pm" is noon.
function toMinute(hour: number, minute: number, meridiem: string): number {
  const hourOfDay = (hour % 12) + (meridiem === 'pm' ? 12 : 0);
  return hourOfDay * MINUTES_PER_HOUR + minute;
}

function findTimes(
  text: string,
): { startMinute: number; endMinute: number } | undefined {
  const separator = String.raw`\s*(?:to|until|till|-)\s*`;
  const clock = String.raw`(\d{1,2})(?::(\d{2}))?\s*(am|pm)`;
  const twelveHour = new RegExp(`\\b${clock}${separator}${clock}\\b`).exec(
    text,
  );
  const twentyFourHour = new RegExp(
    String.raw`\b(\d{1,2}):(\d{2})${separator}(\d{1,2}):(\d{2})\b`,
  ).exec(text);

  let startMinute: number;
  let endMinute: number;
  if (twelveHour) {
    const [, startHour, startMin, startMeridiem, endHour, endMin, endMeridiem] =
      twelveHour;
    const hours = [Number(startHour), Number(endHour)];
    if (hours.some((hour) => hour < 1 || hour > 12)) return undefined;
    startMinute = toMinute(hours[0], Number(startMin ?? 0), startMeridiem);
    endMinute = toMinute(hours[1], Number(endMin ?? 0), endMeridiem);
  } else if (twentyFourHour) {
    const [, startHour, startMin, endHour, endMin] = twentyFourHour.map(Number);
    startMinute = startHour * MINUTES_PER_HOUR + startMin;
    endMinute = endHour * MINUTES_PER_HOUR + endMin;
  } else {
    return undefined;
  }

  const minutesOk = [startMinute, endMinute].every((m) => m >= 0 && m <= 1440);
  return minutesOk && endMinute > startMinute
    ? { startMinute, endMinute }
    : undefined;
}

export function parseWithRegex(text: string): ParsedConstraints {
  const lower = text.toLowerCase();
  const found: ParsedConstraints = {
    destinationSlug: findDestination(lower),
    days: findDays(lower),
    interests: findInterests(lower),
    pace: findPace(lower),
    budgetPerDayJpy: findBudget(lower),
    ...findTimes(lower),
  };

  // Leaves out the fields that were not found, so the answer only holds facts.
  return Object.fromEntries(
    Object.entries(found).filter(([, value]) => value !== undefined),
  );
}
