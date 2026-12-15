import {
  destinationSummarySchema,
  type Category,
  type DestinationSummary,
  type Place,
} from '@ryokougo/shared';
import { query } from './client.js';
import { loadPlaces } from './load-places.js';

type DestinationRow = {
  slug: string;
  name: string;
  country: string;
  center_lat: number;
  center_lng: number;
  bbox_south: number;
  bbox_west: number;
  bbox_north: number;
  bbox_east: number;
};

type CountRow = {
  destination_slug: string;
  category: Category;
  count: number;
};

export async function getDestinationSummaries(): Promise<DestinationSummary[]> {
  const destinations = await query<DestinationRow>(
    `SELECT slug, name, country, center_lat, center_lng,
            bbox_south, bbox_west, bbox_north, bbox_east
     FROM destinations
     ORDER BY slug`,
  );
  const counts = await query<CountRow>(
    `SELECT destination_slug, category, count(*)::int AS count
     FROM places
     GROUP BY destination_slug, category`,
  );

  return destinations.map((row) => {
    const placeCounts: Record<Category, number> = {
      temple_shrine: 0,
      museum: 0,
      park: 0,
      food: 0,
      shopping: 0,
      landmark: 0,
    };
    for (const count of counts) {
      if (count.destination_slug === row.slug) {
        placeCounts[count.category] = count.count;
      }
    }

    return destinationSummarySchema.parse({
      slug: row.slug,
      name: row.name,
      country: row.country,
      center: { lat: row.center_lat, lng: row.center_lng },
      boundingBox: {
        south: row.bbox_south,
        west: row.bbox_west,
        north: row.bbox_north,
        east: row.bbox_east,
      },
      placeCounts,
    });
  });
}

// Null means the destination does not exist. An empty list means it exists
// but has no places yet.
export async function getPlaces(slug: string): Promise<Place[] | null> {
  const found = await query<{ slug: string }>(
    'SELECT slug FROM destinations WHERE slug = $1',
    [slug],
  );
  if (found.length === 0) return null;
  return loadPlaces(slug);
}
