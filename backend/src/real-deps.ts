import { getDestinationSummaries, getPlaces } from './db/destinations.js';
import { loadItinerary, saveItinerary } from './db/itineraries.js';
import type { Deps } from './deps.js';
import type { PromptParser } from './parse/prompt-parser.js';
import { solve } from './solver/solve.js';
import type { TravelProvider } from './travel/provider.js';

export function createRealDeps(
  travel: TravelProvider,
  parsePrompt: PromptParser,
): Deps {
  return {
    getDestinations: getDestinationSummaries,
    getPlaces,
    saveItinerary,
    loadItinerary,
    getTravelTimes: (places) => travel.getTravelTimes(places),
    parsePrompt,
    solve,
  };
}
