import type { Pace } from '@ryokougo/shared';

// Every number below is a tunable guess, not a measured value.

// Extra score for a place whose category the traveller asked for.
export const INTEREST_BONUS = 3;

// Large enough that a must-see place always ranks above every other place.
export const MUST_SEE_BONUS = 100;

export const PACE_CAPS: Record<Pace, number> = {
  relaxed: 4,
  normal: 6,
  packed: 8,
};

// Keeps the insertion search small. Must-see and locked places are always kept.
export const MAX_CANDIDATES = 50;

export const MAX_TWO_OPT_PASSES = 100;
