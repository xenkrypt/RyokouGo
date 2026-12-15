import type { Destination, Place } from '@ryokougo/shared';

// The database needs the source ids next to the place, so they travel together.
export type FoundPlace = {
  place: Place;
  hasEnglishName: boolean;
  source: string;
  osmType: string;
  osmId: number;
};

export type DropReason =
  | 'no_name'
  | 'no_category'
  | 'no_coordinates'
  | 'invalid'
  | 'duplicate'
  | 'over_category_cap';

export type FetchReport = {
  fromCache: boolean;
  fetched: number;
  kept: number;
  dropped: Record<DropReason, number>;
  invalidDetails: string[];
  unparsedHours: string[];
};

export type FetchResult = {
  places: FoundPlace[];
  report: FetchReport;
};

export interface PlacesProvider {
  fetchPlaces(destination: Destination): Promise<FetchResult>;
}
