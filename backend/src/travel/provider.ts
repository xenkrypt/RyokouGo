import type { Place } from '@ryokougo/shared';
import type { TravelCache } from '../cache/travel-cache.js';
import {
  estimateTravelMinutes,
  toWholeMinutes,
  transitMinutes,
} from './estimate.js';
import { distanceKm } from './haversine.js';
import { fetchWalkingMinutes } from './ors-client.js';

export type TravelTimes = {
  minutes: (fromId: string, toId: string) => number;
  // "openrouteservice" only when every pair came from ORS data (fresh or cached).
  source: 'openrouteservice' | 'estimate';
};

type Options = {
  apiKey?: string;
  cache: TravelCache;
  fetchImpl?: typeof fetch;
};

type Pair = {
  from: Place;
  to: Place;
  fromIndex: number;
  toIndex: number;
  key: string;
};

function cacheKey(fromId: string, toId: string): string {
  return `travel:${fromId}:${toId}`;
}

function allPairs(places: Place[]): Pair[] {
  const pairs: Pair[] = [];
  places.forEach((from, fromIndex) => {
    places.forEach((to, toIndex) => {
      if (fromIndex === toIndex) return;
      pairs.push({
        from,
        to,
        fromIndex,
        toIndex,
        key: cacheKey(from.id, to.id),
      });
    });
  });
  return pairs;
}

// Only ORS based values go into the cache. Estimates are cheap to recompute,
// and caching them would keep them in use after ORS works again.
export class TravelProvider {
  constructor(private options: Options) {}

  async getTravelTimes(places: Place[]): Promise<TravelTimes> {
    const pairs = allPairs(places);
    const minutesByKey = await this.options.cache.getMany(
      pairs.map((pair) => pair.key),
    );

    const missing = pairs.filter((pair) => !minutesByKey.has(pair.key));
    const { apiKey } = this.options;
    if (missing.length > 0 && apiKey) {
      const fresh = await this.askOpenRouteService(places, missing, apiKey);
      await this.options.cache.setMany(fresh);
      for (const [key, minutes] of fresh) minutesByKey.set(key, minutes);
    }

    let usedEstimate = false;
    for (const pair of pairs) {
      if (minutesByKey.has(pair.key)) continue;
      minutesByKey.set(pair.key, estimateTravelMinutes(pair.from, pair.to));
      usedEstimate = true;
    }

    return {
      minutes: (fromId, toId) => {
        if (fromId === toId) return 0;
        const minutes = minutesByKey.get(cacheKey(fromId, toId));
        if (minutes === undefined) {
          throw new Error(`No travel time for ${fromId} to ${toId}`);
        }
        return minutes;
      },
      source:
        pairs.length > 0 && !usedEstimate ? 'openrouteservice' : 'estimate',
    };
  }

  private async askOpenRouteService(
    places: Place[],
    missing: Pair[],
    apiKey: string,
  ): Promise<Map<string, number>> {
    const fresh = new Map<string, number>();
    const matrix = await fetchWalkingMinutes(
      places,
      apiKey,
      this.options.fetchImpl,
    );
    if (!matrix) return fresh;

    for (const pair of missing) {
      const walking = matrix[pair.fromIndex][pair.toIndex];
      if (walking === null) continue;

      const transit = transitMinutes(distanceKm(pair.from, pair.to));
      fresh.set(pair.key, toWholeMinutes(Math.min(walking, transit)));
    }
    return fresh;
  }
}
