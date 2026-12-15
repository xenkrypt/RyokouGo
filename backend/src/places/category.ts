import type { Category } from '@ryokougo/shared';
import type { OsmTags } from './osm-element.js';

// If a place matches more than one category, the first match below wins.
export function getCategory(tags: OsmTags): Category | null {
  const isBuddhistOrShinto =
    tags.religion === 'buddhist' || tags.religion === 'shinto';
  if (tags.amenity === 'place_of_worship' && isBuddhistOrShinto) {
    return 'temple_shrine';
  }
  if (tags.building === 'temple' || tags.building === 'shrine') {
    return 'temple_shrine';
  }

  if (tags.tourism === 'museum' || tags.tourism === 'gallery') {
    return 'museum';
  }

  if (tags.leisure === 'park' || tags.leisure === 'garden') {
    return 'park';
  }

  // Restaurants and cafes are everywhere, so only the ones with a wiki tag count.
  const isRestaurantOrCafe =
    tags.amenity === 'restaurant' || tags.amenity === 'cafe';
  if (isRestaurantOrCafe && (tags.wikidata || tags.wikipedia)) {
    return 'food';
  }

  if (tags.shop === 'mall' || tags.shop === 'department_store') {
    return 'shopping';
  }
  if (tags.amenity === 'marketplace') {
    return 'shopping';
  }

  if (tags.tourism === 'attraction' || tags.tourism === 'viewpoint') {
    return 'landmark';
  }
  if (tags.historic === 'castle' || tags.historic === 'monument') {
    return 'landmark';
  }

  return null;
}
