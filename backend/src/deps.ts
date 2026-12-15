import type {
  DestinationSummary,
  Itinerary,
  ParsePromptResponse,
  Place,
  SavedItinerary,
  TripRequest,
} from '@ryokougo/shared';
import type { TravelLookup } from './solver/types.js';
import type { TravelTimes } from './travel/provider.js';

export type NewItinerary = {
  name: string | null;
  request: TripRequest;
  itinerary: Itinerary;
};

// Everything the API needs from the outside world. The real versions live in
// real-deps.ts, tests pass small fakes.
export type Deps = {
  getDestinations: () => Promise<DestinationSummary[]>;
  // Resolves to null when the destination does not exist.
  getPlaces: (destinationSlug: string) => Promise<Place[] | null>;
  saveItinerary: (record: NewItinerary) => Promise<string>;
  loadItinerary: (id: string) => Promise<SavedItinerary | null>;
  getTravelTimes: (places: Place[]) => Promise<TravelTimes>;
  // Turns a sentence into suggested form values. It never plans anything.
  parsePrompt: (text: string) => Promise<ParsePromptResponse>;
  // A dependency so a test can make it return a broken plan.
  solve: (
    request: TripRequest,
    places: Place[],
    travel: TravelLookup,
  ) => Itinerary;
};
