import { z } from 'zod';

// The app only remembers which trips were saved. The trips themselves live on
// the server and are opened by their id.
const savedTripEntrySchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  destinationSlug: z.string(),
  savedAt: z.string(),
});

export type SavedTripEntry = z.infer<typeof savedTripEntrySchema>;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const STORAGE_KEY = 'ryokougo.savedTrips';
const MAX_ENTRIES = 50;

// Reading window.localStorage can itself throw, for example when the browser
// blocks storage.
function browserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function listSavedTrips(
  storage: StorageLike | null = browserStorage(),
): SavedTripEntry[] {
  if (!storage) return [];
  try {
    const text = storage.getItem(STORAGE_KEY);
    if (!text) return [];
    const result = z.array(savedTripEntrySchema).safeParse(JSON.parse(text));
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

function writeList(storage: StorageLike | null, entries: SavedTripEntry[]) {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Storage is full or blocked. The list then only lasts for this visit.
  }
}

// Returns the new list even when it could not be stored.
export function addSavedTrip(
  entry: SavedTripEntry,
  storage: StorageLike | null = browserStorage(),
): SavedTripEntry[] {
  const others = listSavedTrips(storage).filter((item) => item.id !== entry.id);
  const entries = [entry, ...others].slice(0, MAX_ENTRIES);
  writeList(storage, entries);
  return entries;
}

export function removeSavedTrip(
  id: string,
  storage: StorageLike | null = browserStorage(),
): SavedTripEntry[] {
  const entries = listSavedTrips(storage).filter((item) => item.id !== id);
  writeList(storage, entries);
  return entries;
}
