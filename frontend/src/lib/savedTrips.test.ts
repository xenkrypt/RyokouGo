import { describe, expect, it } from 'vitest';
import {
  addSavedTrip,
  listSavedTrips,
  removeSavedTrip,
  type SavedTripEntry,
} from './savedTrips';

// Labelled fakes for the browser storage. Nothing here touches a real browser.
function makeFakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    data,
  };
}

const brokenStorage = {
  getItem: () => {
    throw new Error('storage is blocked');
  },
  setItem: () => {
    throw new Error('storage is full');
  },
};

function entry(id: string, name: string | null = null): SavedTripEntry {
  return {
    id,
    name,
    destinationSlug: 'kyoto',
    savedAt: '2026-12-15T10:00:00.000Z',
  };
}

describe('saved trips', () => {
  it('starts empty', () => {
    expect(listSavedTrips(makeFakeStorage())).toEqual([]);
  });

  it('lists added trips, newest first', () => {
    const storage = makeFakeStorage();

    addSavedTrip(entry('one'), storage);
    addSavedTrip(entry('two', 'Second'), storage);

    expect(listSavedTrips(storage).map((item) => item.id)).toEqual([
      'two',
      'one',
    ]);
    expect(listSavedTrips(storage)[0].name).toBe('Second');
  });

  it('keeps one entry per id and moves it to the front', () => {
    const storage = makeFakeStorage();
    addSavedTrip(entry('one'), storage);
    addSavedTrip(entry('two'), storage);

    addSavedTrip(entry('one', 'Renamed'), storage);

    const list = listSavedTrips(storage);
    expect(list.map((item) => item.id)).toEqual(['one', 'two']);
    expect(list[0].name).toBe('Renamed');
  });

  it('removes one trip and leaves the others', () => {
    const storage = makeFakeStorage();
    addSavedTrip(entry('one'), storage);
    addSavedTrip(entry('two'), storage);

    const remaining = removeSavedTrip('one', storage);

    expect(remaining.map((item) => item.id)).toEqual(['two']);
    expect(listSavedTrips(storage).map((item) => item.id)).toEqual(['two']);
  });

  it('does nothing when removing an id that is not in the list', () => {
    const storage = makeFakeStorage();
    addSavedTrip(entry('one'), storage);

    expect(removeSavedTrip('missing', storage).map((item) => item.id)).toEqual([
      'one',
    ]);
  });

  it('keeps at most 50 trips', () => {
    const storage = makeFakeStorage();
    for (let i = 0; i < 55; i++) addSavedTrip(entry(`trip-${i}`), storage);

    const list = listSavedTrips(storage);
    expect(list).toHaveLength(50);
    expect(list[0].id).toBe('trip-54');
  });

  it('treats stored text that is not valid as an empty list', () => {
    expect(
      listSavedTrips(makeFakeStorage({ 'ryokougo.savedTrips': '{not json' })),
    ).toEqual([]);
    expect(
      listSavedTrips(makeFakeStorage({ 'ryokougo.savedTrips': '[{"id":1}]' })),
    ).toEqual([]);
  });
});

describe('saved trips when storage does not work', () => {
  it('reads an empty list when storage throws or is missing', () => {
    expect(listSavedTrips(brokenStorage)).toEqual([]);
    expect(listSavedTrips(null)).toEqual([]);
  });

  it('still returns the new list when it cannot be stored', () => {
    expect(addSavedTrip(entry('one'), brokenStorage)).toEqual([entry('one')]);
    expect(addSavedTrip(entry('one'), null)).toEqual([entry('one')]);
  });

  it('does not throw when removing', () => {
    expect(removeSavedTrip('one', brokenStorage)).toEqual([]);
    expect(removeSavedTrip('one', null)).toEqual([]);
  });

  it('works without a browser, where window does not exist', () => {
    expect(listSavedTrips()).toEqual([]);
    expect(addSavedTrip(entry('one'))).toEqual([entry('one')]);
  });
});
