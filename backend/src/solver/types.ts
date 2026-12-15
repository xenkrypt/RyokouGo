import type { Place, TripRequest } from '@ryokougo/shared';

export type TravelLookup = (fromId: string, toId: string) => number;

export type TimedStop = {
  place: Place;
  arriveMinute: number;
  departMinute: number;
  travelMinutesFromPrevious: number;
};

// A plan is one list of places per day, in visiting order.
export type Plan = Place[][];

export type Context = {
  request: TripRequest;
  travel: TravelLookup;
};
