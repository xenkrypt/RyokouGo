import type { Category, OpeningHours } from '@ryokougo/shared';

type CategoryDefaults = {
  visitMinutes: number;
  costJpy: number;
  hours: OpeningHours;
};

const MONDAY = 1;

function dailyHours(
  open: number,
  close: number,
  closedDays: number[] = [],
): OpeningHours {
  const week: OpeningHours = [];
  for (let day = 0; day < 7; day++) {
    week.push(closedDays.includes(day) ? [] : [{ open, close }]);
  }
  return week;
}

// All values here are estimates, not data from OSM. They are used when a place
// has no opening_hours tag or the tag cannot be parsed.
export function getCategoryDefaults(category: Category): CategoryDefaults {
  switch (category) {
    case 'temple_shrine':
      return {
        visitMinutes: 45,
        costJpy: 500,
        hours: dailyHours(6 * 60, 17 * 60),
      };
    case 'museum':
      return {
        visitMinutes: 90,
        costJpy: 1000,
        hours: dailyHours(9 * 60 + 30, 17 * 60, [MONDAY]),
      };
    case 'park':
      return {
        visitMinutes: 60,
        costJpy: 0,
        hours: dailyHours(6 * 60, 20 * 60),
      };
    case 'food':
      return {
        visitMinutes: 60,
        costJpy: 1500,
        hours: dailyHours(11 * 60, 21 * 60),
      };
    case 'shopping':
      return {
        visitMinutes: 60,
        costJpy: 0,
        hours: dailyHours(10 * 60, 20 * 60),
      };
    case 'landmark':
      return {
        visitMinutes: 45,
        costJpy: 0,
        hours: dailyHours(0, 24 * 60),
      };
  }
}
