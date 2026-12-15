import { describe, expect, it } from 'vitest';
import {
  applyConstraints,
  defaultForm,
  formFromRequest,
  formToRequest,
  validateForm,
  type TripForm,
} from './tripForm';

function makeForm(changes: Partial<TripForm> = {}): TripForm {
  return { ...defaultForm('kyoto', 1), ...changes };
}

describe('validateForm', () => {
  it('accepts the default form', () => {
    expect(validateForm(makeForm())).toEqual([]);
  });

  it('asks for a destination', () => {
    expect(validateForm(makeForm({ destinationSlug: '' }))).toEqual([
      'Choose a destination.',
    ]);
  });

  it('wants 1 to 5 days', () => {
    expect(validateForm(makeForm({ days: 0 }))).toHaveLength(1);
    expect(validateForm(makeForm({ days: 6 }))).toHaveLength(1);
    expect(validateForm(makeForm({ days: 1 }))).toEqual([]);
    expect(validateForm(makeForm({ days: 5 }))).toEqual([]);
  });

  it('wants the end after the start', () => {
    const problems = validateForm(
      makeForm({ startTime: '12:00', endTime: '12:00' }),
    );
    expect(problems).toEqual(['The end time must be after the start time.']);
    expect(
      validateForm(makeForm({ startTime: '18:00', endTime: '09:00' })),
    ).toHaveLength(1);
  });

  it('reports a missing time', () => {
    expect(validateForm(makeForm({ startTime: '' }))).toEqual([
      'Enter a start time.',
    ]);
    expect(validateForm(makeForm({ endTime: '' }))).toEqual([
      'Enter an end time.',
    ]);
  });

  it('accepts an empty budget and whole yen, and rejects anything else', () => {
    expect(validateForm(makeForm({ budget: '' }))).toEqual([]);
    expect(validateForm(makeForm({ budget: '0' }))).toEqual([]);
    expect(validateForm(makeForm({ budget: '5000' }))).toEqual([]);
    expect(validateForm(makeForm({ budget: '-5' }))).toHaveLength(1);
    expect(validateForm(makeForm({ budget: '12.5' }))).toHaveLength(1);
    expect(validateForm(makeForm({ budget: 'abc' }))).toHaveLength(1);
  });

  it('allows at most 10 must-see places', () => {
    const ten = Array.from({ length: 10 }, (_, i) => `p${i}`);
    expect(validateForm(makeForm({ mustSee: ten }))).toEqual([]);
    expect(validateForm(makeForm({ mustSee: [...ten, 'p10'] }))).toHaveLength(
      1,
    );
  });
});

describe('formToRequest', () => {
  it('turns the form into a trip request with minutes and no locks', () => {
    const request = formToRequest(
      makeForm({
        days: 3,
        startTime: '08:30',
        endTime: '17:00',
        startWeekday: 6,
        interests: ['park'],
        pace: 'packed',
        mustSee: ['a'],
      }),
    );

    expect(request).toEqual({
      destinationSlug: 'kyoto',
      days: 3,
      startWeekday: 6,
      startMinute: 510,
      endMinute: 1020,
      interests: ['park'],
      pace: 'packed',
      mustSee: ['a'],
      lockedStops: [],
    });
  });

  it('only includes a budget when one was entered', () => {
    expect('budgetPerDayJpy' in formToRequest(makeForm())).toBe(false);
    expect(formToRequest(makeForm({ budget: '3000' })).budgetPerDayJpy).toBe(
      3000,
    );
    expect(formToRequest(makeForm({ budget: '0' })).budgetPerDayJpy).toBe(0);
  });
});

describe('formFromRequest', () => {
  it('gives back the form that made the request', () => {
    const form = makeForm({
      budget: '4000',
      mustSee: ['a', 'b'],
      startWeekday: 4,
    });
    expect(formFromRequest(formToRequest(form))).toEqual(form);
  });
});

describe('applyConstraints', () => {
  const known = ['kyoto', 'tokyo'];

  it('changes nothing when nothing was found', () => {
    expect(applyConstraints(makeForm(), {}, known)).toEqual(makeForm());
  });

  it('fills the fields that were found and keeps the others', () => {
    const form = makeForm({ budget: '9000', startWeekday: 3 });

    const result = applyConstraints(
      form,
      {
        days: 4,
        interests: ['food'],
        pace: 'relaxed',
        startMinute: 570,
        endMinute: 1020,
      },
      known,
    );

    expect(result).toEqual({
      ...form,
      days: 4,
      interests: ['food'],
      pace: 'relaxed',
      startTime: '09:30',
      endTime: '17:00',
    });
  });

  it('writes the budget as text', () => {
    expect(
      applyConstraints(makeForm(), { budgetPerDayJpy: 15000 }, known).budget,
    ).toBe('15000');
  });

  it('switches the destination and clears the must-see places', () => {
    const form = makeForm({ mustSee: ['a', 'b'] });

    const result = applyConstraints(form, { destinationSlug: 'tokyo' }, known);

    expect(result.destinationSlug).toBe('tokyo');
    expect(result.mustSee).toEqual([]);
  });

  it('keeps the must-see places when the destination is the same', () => {
    const form = makeForm({ mustSee: ['a'] });

    const result = applyConstraints(form, { destinationSlug: 'kyoto' }, known);

    expect(result.mustSee).toEqual(['a']);
  });

  it('ignores a destination the app has not loaded', () => {
    const result = applyConstraints(makeForm(), { destinationSlug: 'tokyo' }, [
      'kyoto',
    ]);

    expect(result.destinationSlug).toBe('kyoto');
  });

  it('does not fill a time of 24:00 because the time input cannot show it', () => {
    const result = applyConstraints(makeForm(), { endMinute: 1440 }, known);

    expect(result.endTime).toBe('18:00');
  });
});
