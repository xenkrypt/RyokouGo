import type { Place, TripRequest } from '@ryokougo/shared';

// Must-see and locked ids that are not places of the destination.
export function findUnknownPlaceIds(
  request: TripRequest,
  places: Place[],
): string[] {
  const knownIds = new Set(places.map((place) => place.id));
  const askedIds = [
    ...request.mustSee,
    ...request.lockedStops.map((stop) => stop.placeId),
  ];
  return askedIds.filter((id) => !knownIds.has(id));
}
