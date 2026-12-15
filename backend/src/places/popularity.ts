import type { OsmTags } from './osm-element.js';

// OSM has no ratings or visitor numbers. This is only an estimate built from
// tags that tend to appear on well known places, so treat it as rough.
export function getPopularity(tags: OsmTags): number {
  let score = 1;
  if (tags.wikidata) score += 1;
  if (tags.wikipedia) score += 1;
  if (isWorldHeritage(tags)) score += 1;
  if (tags.tourism === 'attraction' || tags.tourism === 'museum') score += 1;
  return Math.min(score, 5);
}

// Only the top heritage level counts. In the Tokyo and Kyoto data heritage=1 is
// always a UNESCO site, while heritage=2 is a national listing that also covers
// things like old water towers and lock gates, which are not popular sights.
function isWorldHeritage(tags: OsmTags): boolean {
  if (tags.heritage === '1' || tags['heritage:operator'] === 'whc') return true;
  return Object.keys(tags).some((key) => key.startsWith('whc:'));
}
