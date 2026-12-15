import type { Category, Pace, TripRequest } from '@ryokougo/shared';
import { formatMinutes, parseTime } from './time';

export const MAX_MUST_SEE = 10;

// What the sidebar edits. Times and the budget stay text, as typed.
export type TripForm = {
  destinationSlug: string;
  days: number;
  startTime: string;
  endTime: string;
  startWeekday: number;
  interests: Category[];
  pace: Pace;
  budget: string;
  mustSee: string[];
};

export function defaultForm(
  destinationSlug: string,
  startWeekday: number,
): TripForm {
  return {
    destinationSlug,
    days: 2,
    startTime: '09:00',
    endTime: '18:00',
    startWeekday,
    interests: ['temple_shrine', 'museum', 'park', 'landmark'],
    pace: 'normal',
    budget: '',
    mustSee: [],
  };
}

export function validateForm(form: TripForm): string[] {
  const problems: string[] = [];

  if (!form.destinationSlug) problems.push('Choose a destination.');
  if (!Number.isInteger(form.days) || form.days < 1 || form.days > 5) {
    problems.push('Days must be a whole number from 1 to 5.');
  }

  const start = parseTime(form.startTime);
  const end = parseTime(form.endTime);
  if (start === null) problems.push('Enter a start time.');
  if (end === null) problems.push('Enter an end time.');
  if (start !== null && end !== null && end <= start) {
    problems.push('The end time must be after the start time.');
  }

  if (form.budget !== '' && !/^\d+$/.test(form.budget)) {
    problems.push('Budget must be a whole number of yen, or empty.');
  }
  if (form.mustSee.length > MAX_MUST_SEE) {
    problems.push(`Choose at most ${MAX_MUST_SEE} must-see places.`);
  }
  return problems;
}

// Only call this when validateForm found no problems.
export function formToRequest(form: TripForm): TripRequest {
  const startMinute = parseTime(form.startTime);
  const endMinute = parseTime(form.endTime);
  if (startMinute === null || endMinute === null) {
    throw new Error('The form has an invalid time');
  }

  const request: TripRequest = {
    destinationSlug: form.destinationSlug,
    days: form.days,
    startWeekday: form.startWeekday,
    startMinute,
    endMinute,
    interests: form.interests,
    pace: form.pace,
    mustSee: form.mustSee,
    lockedStops: [],
  };
  if (form.budget !== '') request.budgetPerDayJpy = Number(form.budget);
  return request;
}

export function formFromRequest(request: TripRequest): TripForm {
  return {
    destinationSlug: request.destinationSlug,
    days: request.days,
    startTime: formatMinutes(request.startMinute),
    endTime: formatMinutes(request.endMinute),
    startWeekday: request.startWeekday,
    interests: request.interests,
    pace: request.pace,
    budget:
      request.budgetPerDayJpy === undefined
        ? ''
        : String(request.budgetPerDayJpy),
    mustSee: request.mustSee,
  };
}
