import type { Place } from '@ryokougo/shared';
import { useEffect, useRef, useState } from 'react';
import { getPlaces } from './api';

// Loads the places of every destination in the list once, and keeps them.
// The form and the plan can point at two different destinations.
export function usePlaces(
  slugs: string[],
  onError: (message: string) => void,
): Record<string, Place[]> {
  const [placesBySlug, setPlacesBySlug] = useState<Record<string, Place[]>>({});
  const requested = useRef(new Set<string>());

  const key = slugs.join(',');
  useEffect(() => {
    for (const slug of key.split(',')) {
      if (slug === '' || requested.current.has(slug)) continue;
      requested.current.add(slug);

      getPlaces(slug)
        .then((places) =>
          setPlacesBySlug((current) => ({ ...current, [slug]: places })),
        )
        .catch((error: Error) => {
          // Forget it, so that choosing the destination again tries again.
          requested.current.delete(slug);
          onError(error.message);
        });
    }
  }, [key, onError]);

  return placesBySlug;
}
