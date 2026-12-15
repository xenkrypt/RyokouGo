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

// There is no login and no way to delete a plan, so old ones expire and the
// table has a size limit. Whoever opens an expired link gets a 404.
const KEEP_DAYS = 90;
const KEEP_AT_MOST = 5000;

async function deleteOldItineraries(): Promise<void> {
  await query(
    `DELETE FROM itineraries
     WHERE created_at < now() - make_interval(days => $1)
        OR id IN (
          SELECT id FROM itineraries
          ORDER BY created_at DESC
          OFFSET $2
        )`,
    [KEEP_DAYS, KEEP_AT_MOST],
  );
}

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
  // After the insert, so the new plan is the newest and is never deleted here.
  await deleteOldItineraries();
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
