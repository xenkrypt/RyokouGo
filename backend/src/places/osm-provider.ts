import type { Destination } from '@ryokougo/shared';
import { normaliseElement } from './normalise.js';
import { buildQuery, fetchElements } from './overpass-client.js';
import type {
  DropReason,
  FetchResult,
  FoundPlace,
  PlacesProvider,
} from './places-provider.js';
import {
  capPerCategory,
  removeDuplicates,
  sortStrongestFirst,
} from './select-places.js';

const MAX_INVALID_DETAILS = 5;

export class OsmProvider implements PlacesProvider {
  async fetchPlaces(destination: Destination): Promise<FetchResult> {
    const { elements, fromCache } = await fetchElements(
      destination.slug,
      buildQuery(destination.boundingBox),
    );

    const dropped: Record<DropReason, number> = {
      no_name: 0,
      no_category: 0,
      no_coordinates: 0,
      invalid: 0,
      duplicate: 0,
      over_category_cap: 0,
    };
    const invalidDetails: string[] = [];
    const unparsedHoursById = new Map<string, string>();
    const candidates: FoundPlace[] = [];

    for (const element of elements) {
      const result = normaliseElement(element, destination.slug);
      if ('dropReason' in result) {
        dropped[result.dropReason] += 1;
        if (result.detail && invalidDetails.length < MAX_INVALID_DETAILS) {
          invalidDetails.push(result.detail);
        }
        continue;
      }
      candidates.push(result.found);
      if (result.unparsedHours) {
        unparsedHoursById.set(result.found.place.id, result.unparsedHours);
      }
    }

    const sorted = sortStrongestFirst(candidates);
    const withoutDuplicates = removeDuplicates(sorted);
    dropped.duplicate = withoutDuplicates.removed;
    const capped = capPerCategory(withoutDuplicates.kept);
    dropped.over_category_cap = capped.removed;

    const unparsedHours = capped.kept
      .map((found) => unparsedHoursById.get(found.place.id))
      .filter((value): value is string => value !== undefined);

    return {
      places: capped.kept,
      report: {
        fromCache,
        fetched: elements.length,
        kept: capped.kept.length,
        dropped,
        invalidDetails,
        unparsedHours,
      },
    };
  }
}
