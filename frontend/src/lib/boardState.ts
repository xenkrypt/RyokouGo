import type {
  Itinerary,
  ReoptimizeRequest,
  TravelSource,
  TripRequest,
} from '@ryokougo/shared';

export type BoardStop = {
  placeId: string;
  locked: boolean;
  // Times come from the last plan the server returned. After the board is
  // changed they are out of date, see Board.stale.
  arriveMinute: number;
  departMinute: number;
  travelMinutesFromPrevious: number;
};

export type Board = {
  // One list per trip day, in visiting order. Index 0 is day 1.
  days: BoardStop[][];
  dropped: Itinerary['dropped'];
  totalScore: number;
  totalTravelMinutes: number;
  // Null for a saved trip, because the server does not store the source.
  travelSource: TravelSource | null;
  // True once a stop was moved or a lock changed since the last server answer.
  stale: boolean;
};

export function boardFromItinerary(
  itinerary: Itinerary,
  travelSource: TravelSource | null,
  lockedPlaceIds: string[],
): Board {
  const locked = new Set(lockedPlaceIds);
  const days = [...itinerary.days]
    .sort((a, b) => a.day - b.day)
    .map((day) =>
      day.stops.map((stop) => ({ ...stop, locked: locked.has(stop.placeId) })),
    );

  return {
    days,
    dropped: itinerary.dropped,
    totalScore: itinerary.totalScore,
    totalTravelMinutes: itinerary.totalTravelMinutes,
    travelSource,
    stale: false,
  };
}

export function findStop(
  board: Board,
  placeId: string,
): { dayIndex: number; index: number } | null {
  for (let dayIndex = 0; dayIndex < board.days.length; dayIndex++) {
    const index = board.days[dayIndex].findIndex(
      (stop) => stop.placeId === placeId,
    );
    if (index !== -1) return { dayIndex, index };
  }
  return null;
}

// Takes the stop out of its day and puts it at toIndex in the target day.
// toIndex counts in the target list after the stop was taken out, the same way
// as moving an item inside an array. Moving a stop locks it.
export function moveStop(
  board: Board,
  placeId: string,
  toDayIndex: number,
  toIndex: number,
): Board {
  const from = findStop(board, placeId);
  if (!from || toDayIndex < 0 || toDayIndex >= board.days.length) return board;

  const moving = board.days[from.dayIndex][from.index];
  const withoutStop = board.days.map((stops, dayIndex) =>
    dayIndex === from.dayIndex
      ? stops.filter((stop) => stop.placeId !== placeId)
      : stops,
  );

  const position = Math.min(
    Math.max(toIndex, 0),
    withoutStop[toDayIndex].length,
  );
  if (from.dayIndex === toDayIndex && position === from.index) return board;

  const days = withoutStop.map((stops, dayIndex) =>
    dayIndex === toDayIndex
      ? [
          ...stops.slice(0, position),
          { ...moving, locked: true },
          ...stops.slice(position),
        ]
      : stops,
  );
  return { ...board, days, stale: true };
}

// Ids of the droppable day areas, so a stop can be dropped into an empty day.
export function dayContainerId(dayIndex: number): string {
  return `day-${dayIndex}`;
}

export function dayIndexOfContainerId(id: string): number | null {
  const match = /^day-(\d+)$/.exec(id);
  return match ? Number(match[1]) : null;
}

// Where a dragged stop lands, given the id of what it was dropped on.
// A day area means the end of that day. A stop in the same day means that
// stop's position. A stop in another day means before it, or after it when the
// dragged card is in the lower half of that stop.
export function dropTarget(
  board: Board,
  activeId: string,
  overId: string,
  isBelowMiddle: boolean,
): { dayIndex: number; index: number } | null {
  const from = findStop(board, activeId);
  if (!from) return null;

  const containerIndex = dayIndexOfContainerId(overId);
  if (containerIndex !== null) {
    if (containerIndex >= board.days.length) return null;
    return {
      dayIndex: containerIndex,
      index: board.days[containerIndex].length,
    };
  }

  const over = findStop(board, overId);
  if (!over) return null;
  if (over.dayIndex === from.dayIndex) return over;
  return {
    dayIndex: over.dayIndex,
    index: over.index + (isBelowMiddle ? 1 : 0),
  };
}

export function toggleLock(board: Board, placeId: string): Board {
  const days = board.days.map((stops) =>
    stops.map((stop) =>
      stop.placeId === placeId ? { ...stop, locked: !stop.locked } : stop,
    ),
  );
  return { ...board, days, stale: true };
}

// Locked stops with their current day, day by day in board order.
export function lockedStopsOf(board: Board): TripRequest['lockedStops'] {
  return board.days.flatMap((stops, dayIndex) =>
    stops
      .filter((stop) => stop.locked)
      .map((stop) => ({ placeId: stop.placeId, day: dayIndex + 1 })),
  );
}

// The board as an itinerary, in the current order. The times are the old ones.
export function toItinerary(board: Board): Itinerary {
  return {
    days: board.days.map((stops, dayIndex) => ({
      day: dayIndex + 1,
      stops: stops.map((stop) => ({
        placeId: stop.placeId,
        arriveMinute: stop.arriveMinute,
        departMinute: stop.departMinute,
        travelMinutesFromPrevious: stop.travelMinutesFromPrevious,
      })),
    })),
    totalScore: board.totalScore,
    totalTravelMinutes: board.totalTravelMinutes,
    dropped: board.dropped,
  };
}

// The locks come from the board, so the request itself carries none.
export function buildReoptimizeBody(
  request: TripRequest,
  board: Board,
): ReoptimizeRequest {
  return {
    request: { ...request, lockedStops: [] },
    itinerary: toItinerary(board),
    lockedPlaceIds: lockedStopsOf(board).map((stop) => stop.placeId),
  };
}
