import type { SavedTripEntry } from '../lib/savedTrips';

type Props = {
  entries: SavedTripEntry[];
  busy: boolean;
  onLoad: (entry: SavedTripEntry) => void;
  onRemove: (id: string) => void;
};

function describe(entry: SavedTripEntry): string {
  const date = new Date(entry.savedAt).toLocaleDateString();
  return `${entry.name ?? 'Untitled trip'}, ${entry.destinationSlug}, saved ${date}`;
}

export default function SavedTrips({ entries, busy, onLoad, onRemove }: Props) {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Saved trips</h2>
      {entries.length === 0 && (
        <p className="text-sm text-slate-600">No saved trips on this device.</p>
      )}
      <ul className="space-y-2">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="rounded border border-slate-300 bg-white p-2 text-sm"
          >
            <p className="font-medium">{entry.name ?? 'Untitled trip'}</p>
            <p className="text-xs text-slate-600">
              {entry.destinationSlug}, saved{' '}
              {new Date(entry.savedAt).toLocaleDateString()}
            </p>
            <div className="mt-1 flex gap-2">
              <button
                type="button"
                disabled={busy}
                aria-label={`Open ${describe(entry)}`}
                onClick={() => onLoad(entry)}
                className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-100 disabled:opacity-50"
              >
                Open
              </button>
              <button
                type="button"
                disabled={busy}
                aria-label={`Remove from list ${describe(entry)}`}
                onClick={() => onRemove(entry.id)}
                className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-100 disabled:opacity-50"
              >
                Remove from list
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-600">
        Removing a trip here only removes it from this list. The server deletes
        saved trips after 90 days.
      </p>
    </section>
  );
}
