import { placeSchema, type Place } from '@ryokougo/shared';
import { query } from './client.js';

type PlaceRow = {
  id: string;
  destination_slug: string;
  name: string;
  name_ja: string | null;
  category: string;
  lat: number;
  lng: number;
  visit_minutes: number;
  cost_jpy: number;
  popularity: number;
  opening_hours: unknown;
  hours_are_default: boolean;
};

export async function loadPlaces(destinationSlug: string): Promise<Place[]> {
  const rows = await query<PlaceRow>(
    `SELECT id, destination_slug, name, name_ja, category, lat, lng,
            visit_minutes, cost_jpy, popularity, opening_hours, hours_are_default
     FROM places
     WHERE destination_slug = $1
     ORDER BY id`,
    [destinationSlug],
  );

  // Parsing again here catches rows that no longer match the schema.
  return rows.map((row) =>
    placeSchema.parse({
      id: row.id,
      destinationSlug: row.destination_slug,
      name: row.name,
      nameJa: row.name_ja,
      category: row.category,
      lat: row.lat,
      lng: row.lng,
      visitMinutes: row.visit_minutes,
      costJpy: row.cost_jpy,
      popularity: row.popularity,
      openingHours: row.opening_hours,
      hoursAreDefault: row.hours_are_default,
    }),
  );
}
