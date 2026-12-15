import { placeSchema } from '@ryokougo/shared';
import { getCategoryDefaults } from './category-defaults.js';
import { getCategory } from './category.js';
import type { OsmElement } from './osm-element.js';
import { parseOpeningHours } from './opening-hours.js';
import { getPopularity } from './popularity.js';
import type { DropReason, FoundPlace } from './places-provider.js';

export const OSM_SOURCE = 'osm';

export type NormaliseResult =
  | { found: FoundPlace; unparsedHours: string | null }
  | { dropReason: DropReason; detail?: string };

export function normaliseElement(
  element: OsmElement,
  destinationSlug: string,
): NormaliseResult {
  const tags = element.tags ?? {};

  const name = tags['name:en'] ?? tags.name ?? tags['name:ja'];
  if (!name) return { dropReason: 'no_name' };

  const category = getCategory(tags);
  if (!category) return { dropReason: 'no_category' };

  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (lat === undefined || lng === undefined) {
    return { dropReason: 'no_coordinates' };
  }

  const defaults = getCategoryDefaults(category);
  const parsedHours = parseOpeningHours(tags.opening_hours);
  const unparsedHours =
    tags.opening_hours && !parsedHours ? tags.opening_hours : null;

  const result = placeSchema.safeParse({
    id: `${OSM_SOURCE}-${element.type}-${element.id}`,
    destinationSlug,
    name,
    nameJa: tags['name:ja'] ?? null,
    category,
    lat,
    lng,
    visitMinutes: defaults.visitMinutes,
    costJpy: defaults.costJpy,
    popularity: getPopularity(tags),
    openingHours: parsedHours ?? defaults.hours,
    hoursAreDefault: parsedHours === null,
  });

  if (!result.success) {
    return { dropReason: 'invalid', detail: result.error.message };
  }

  return {
    found: {
      place: result.data,
      hasEnglishName: Boolean(tags['name:en']),
      source: OSM_SOURCE,
      osmType: element.type,
      osmId: element.id,
    },
    unparsedHours,
  };
}
