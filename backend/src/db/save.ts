import type { Destination } from '@ryokougo/shared';
import type pg from 'pg';
import type { FoundPlace } from '../places/places-provider.js';
import { pool, query } from './client.js';

export async function saveDestination(destination: Destination): Promise<void> {
  await query(
    `INSERT INTO destinations
       (slug, name, country, center_lat, center_lng,
        bbox_south, bbox_west, bbox_north, bbox_east)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (slug) DO UPDATE SET
       name = EXCLUDED.name,
       country = EXCLUDED.country,
       center_lat = EXCLUDED.center_lat,
       center_lng = EXCLUDED.center_lng,
       bbox_south = EXCLUDED.bbox_south,
       bbox_west = EXCLUDED.bbox_west,
       bbox_north = EXCLUDED.bbox_north,
       bbox_east = EXCLUDED.bbox_east`,
    [
      destination.slug,
      destination.name,
      destination.country,
      destination.center.lat,
      destination.center.lng,
      destination.boundingBox.south,
      destination.boundingBox.west,
      destination.boundingBox.north,
      destination.boundingBox.east,
    ],
  );
}

// Replaces all places of a destination in one transaction. Without the delete,
// places that a newer run no longer selects (for example after a lower cap)
// would stay in the table from the older run.
export async function replacePlaces(
  destinationSlug: string,
  places: FoundPlace[],
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM places WHERE destination_slug = $1', [
      destinationSlug,
    ]);
    for (const found of places) {
      await upsertPlace(client, found);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function upsertPlace(
  client: pg.PoolClient,
  found: FoundPlace,
): Promise<void> {
  const { place } = found;
  await client.query(
    `INSERT INTO places
       (id, destination_slug, name, name_ja, category, lat, lng,
        visit_minutes, cost_jpy, popularity, opening_hours, hours_are_default,
        osm_type, osm_id, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     ON CONFLICT (source, osm_type, osm_id) DO UPDATE SET
       destination_slug = EXCLUDED.destination_slug,
       name = EXCLUDED.name,
       name_ja = EXCLUDED.name_ja,
       category = EXCLUDED.category,
       lat = EXCLUDED.lat,
       lng = EXCLUDED.lng,
       visit_minutes = EXCLUDED.visit_minutes,
       cost_jpy = EXCLUDED.cost_jpy,
       popularity = EXCLUDED.popularity,
       opening_hours = EXCLUDED.opening_hours,
       hours_are_default = EXCLUDED.hours_are_default,
       ingested_at = now()`,
    [
      place.id,
      place.destinationSlug,
      place.name,
      place.nameJa,
      place.category,
      place.lat,
      place.lng,
      place.visitMinutes,
      place.costJpy,
      place.popularity,
      JSON.stringify(place.openingHours),
      place.hoursAreDefault,
      found.osmType,
      found.osmId,
      found.source,
    ],
  );
}
