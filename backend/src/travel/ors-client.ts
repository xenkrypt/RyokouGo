import type { Place } from '@ryokougo/shared';
import { z } from 'zod';

// api.openrouteservice.org was shut down in favour of api.heigit.org.
const MATRIX_URL =
  'https://api.heigit.org/openrouteservice/v2/matrix/foot-walking';
const REQUEST_TIMEOUT_MS = 8000;
// The free plan limits are small and can change, so stay well below them.
export const MAX_LOCATIONS = 50;

const responseSchema = z.object({
  durations: z.array(z.array(z.number().nullable())),
});

// Walking minutes between every pair of places: result[from][to], in the same
// order as the places. One request for the whole matrix. Returns null on any
// problem (no connection, timeout, rate limit, bad answer), never throws.
export async function fetchWalkingMinutes(
  places: Place[],
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<(number | null)[][] | null> {
  if (places.length < 2 || places.length > MAX_LOCATIONS) return null;

  try {
    const response = await fetchImpl(MATRIX_URL, {
      method: 'POST',
      headers: { Authorization: apiKey, 'Content-Type': 'application/json' },
      // ORS wants longitude first, then latitude.
      body: JSON.stringify({
        locations: places.map((place) => [place.lng, place.lat]),
        metrics: ['duration'],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`OpenRouteService returned HTTP ${response.status}.`);
      return null;
    }

    const { durations } = responseSchema.parse(await response.json());
    const isSquare =
      durations.length === places.length &&
      durations.every((row) => row.length === places.length);
    if (!isSquare) return null;

    // Durations come back in seconds.
    return durations.map((row) =>
      row.map((seconds) => (seconds === null ? null : seconds / 60)),
    );
  } catch (error) {
    console.warn(`OpenRouteService request failed: ${String(error)}`);
    return null;
  }
}
