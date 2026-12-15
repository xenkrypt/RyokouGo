import type { Place } from '@ryokougo/shared';
import { useState } from 'react';
import { CATEGORY_LABELS } from '../lib/labels';
import { MAX_MUST_SEE } from '../lib/tripForm';

type Props = {
  places: Place[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
};

const MAX_RESULTS = 30;

export default function MustSeePicker({
  places,
  selectedIds,
  onChange,
}: Props) {
  const [search, setSearch] = useState('');

  const text = search.trim().toLowerCase();
  const results = places
    .filter((place) => !selectedIds.includes(place.id))
    .filter(
      (place) =>
        text === '' ||
        place.name.toLowerCase().includes(text) ||
        (place.nameJa ?? '').includes(search.trim()),
    )
    .slice(0, MAX_RESULTS);

  const isFull = selectedIds.length >= MAX_MUST_SEE;
  const nameOf = (id: string) =>
    places.find((place) => place.id === id)?.name ?? id;

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        Must-see places ({selectedIds.length} of {MAX_MUST_SEE})
      </legend>

      {selectedIds.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {selectedIds.map((id) => (
            <li
              key={id}
              className="flex items-center gap-1 rounded-full border border-slate-300 bg-white py-0.5 pr-1 pl-2 text-xs"
            >
              {nameOf(id)}
              <button
                type="button"
                aria-label={`Remove ${nameOf(id)}`}
                onClick={() =>
                  onChange(selectedIds.filter((item) => item !== id))
                }
                className="rounded-full px-1.5 text-slate-700 hover:bg-slate-200"
              >
                x
              </button>
            </li>
          ))}
        </ul>
      )}

      <label className="block text-sm" htmlFor="must-see-search">
        Search places
      </label>
      <input
        id="must-see-search"
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
      />
      {isFull && (
        <p className="text-xs text-slate-600">
          You chose {MAX_MUST_SEE} places. Remove one to add another.
        </p>
      )}

      <ul className="max-h-48 overflow-y-auto rounded border border-slate-200 bg-white">
        {results.length === 0 && (
          <li className="px-2 py-1.5 text-sm text-slate-600">
            {places.length === 0 ? 'Loading places...' : 'No places match.'}
          </li>
        )}
        {results.map((place) => (
          <li key={place.id}>
            <button
              type="button"
              disabled={isFull}
              onClick={() => onChange([...selectedIds, place.id])}
              className="flex w-full flex-col px-2 py-1.5 text-left text-sm hover:bg-slate-100 disabled:opacity-50"
            >
              <span>{place.name}</span>
              <span className="text-xs text-slate-600">
                {CATEGORY_LABELS[place.category]}
                {place.nameJa ? `, ${place.nameJa}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
