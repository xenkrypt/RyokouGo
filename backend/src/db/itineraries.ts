import { savedItinerarySchema, type SavedItinerary } from '@ryokougo/shared';
import type { NewItinerary } from '../deps.js';
import { query } from './client.js';

type ItineraryRow = {
  id: string;
  name: string | null;
  destination_slug: string;
  request: unknown;
  itinerary: unknown;
  created_at: Date;
};

export async function saveItinerary(record: NewItinerary): Promise<string> {
  const rows = await query<{ id: string }>(
    `INSERT INTO itineraries (name, destination_slug, request, itinerary)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [
      record.name,
      record.request.destinationSlug,
      JSON.stringify(record.request),
      JSON.stringify(record.itinerary),
    ],
  );
  return rows[0].id;
}

export async function loadItinerary(
  id: string,
): Promise<SavedItinerary | null> {
  const rows = await query<ItineraryRow>(
    `SELECT id, name, destination_slug, request, itinerary, created_at
     FROM itineraries
     WHERE id = $1`,
    [id],
  );
  if (rows.length === 0) return null;

  const row = rows[0];
  return savedItinerarySchema.parse({
    id: row.id,
    name: row.name,
    destinationSlug: row.destination_slug,
    request: row.request,
    itinerary: row.itinerary,
    createdAt: row.created_at.toISOString(),
  });
}
