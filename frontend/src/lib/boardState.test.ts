import type { Itinerary, TripRequest } from '@ryokougo/shared';
import { describe, expect, it } from 'vitest';
import {
  boardFromItinerary,
  buildReoptimizeBody,
  dayContainerId,
  dayIndexOfContainerId,
  dropTarget,
  lockedStopsOf,
  moveStop,
  toggleLock,
  type Board,
  type BoardStop,
} from './boardState';

function stop(placeId: string, locked = false): BoardStop {
  return {
    placeId,
    locked,
    arriveMinute: 540,
    departMinute: 600,
    travelMinutesFromPrevious: 10,
  };
}

function makeBoard(days: BoardStop[][]): Board {
  return {
    days,
    dropped: [],
    totalScore: 20,
    totalTravelMinutes: 30,
    travelSource: 'estimate',
    stale: false,
  };
}

function ids(board: Board): string[][] {
  return board.days.map((day) => day.map((s) => s.placeId));
}

// Day 1: a b c. Day 2: d. Day 3: empty.
function threeDayBoard(): Board {
  return makeBoard([[stop('a'), stop('b'), stop('c')], [stop('d')], []]);
}

const request: TripRequest = {
  destinationSlug: 'kyoto',
  days: 3,
  startWeekday: 1,
  startMinute: 540,
  endMinute: 1080,
  interests: [],
  pace: 'normal',
  mustSee: [],
  lockedStops: [{ placeId: 'old', day: 1 }],
};

describe('moveStop', () => {
  it('moves a stop later in the same day', () => {
    const moved = moveStop(threeDayBoard(), 'a', 0, 2);
    expect(ids(moved)).toEqual([['b', 'c', 'a'], ['d'], []]);
  });

  it('moves a stop earlier in the same day', () => {
    const moved = moveStop(threeDayBoard(), 'c', 0, 0);
    expect(ids(moved)).toEqual([['c', 'a', 'b'], ['d'], []]);
  });

  it('moves a stop to another day, before the stop at that index', () => {
    const moved = moveStop(threeDayBoard(), 'b', 1, 0);
    expect(ids(moved)).toEqual([['a', 'c'], ['b', 'd'], []]);
  });

  it('moves a stop to the end of another day', () => {
    const moved = moveStop(threeDayBoard(), 'b', 1, 1);
    expect(ids(moved)).toEqual([['a', 'c'], ['d', 'b'], []]);
  });

  it('moves a stop into an empty day', () => {
    const moved = moveStop(threeDayBoard(), 'a', 2, 0);
    expect(ids(moved)).toEqual([['b', 'c'], ['d'], ['a']]);
  });

  it('can empty a day', () => {
    const moved = moveStop(threeDayBoard(), 'd', 2, 0);
    expect(ids(moved)).toEqual([['a', 'b', 'c'], [], ['d']]);
  });

  it('locks the stop it moved and no other', () => {
    const moved = moveStop(threeDayBoard(), 'b', 1, 0);
    expect(moved.days[1][0]).toMatchObject({ placeId: 'b', locked: true });
    const others = moved.days.flat().filter((s) => s.placeId !== 'b');
    expect(others.every((s) => !s.locked)).toBe(true);
  });

  it('keeps a lock that was already set', () => {
    const board = makeBoard([[stop('a', true), stop('b')]]);
    const moved = moveStop(board, 'a', 0, 1);
    expect(moved.days[0][1]).toMatchObject({ placeId: 'a', locked: true });
  });

  it('marks the times as out of date and keeps the old times', () => {
    const moved = moveStop(threeDayBoard(), 'a', 1, 0);
    expect(moved.stale).toBe(true);
    expect(moved.days[1][0].arriveMinute).toBe(540);
    expect(moved.days[1][0].departMinute).toBe(600);
  });

  it('clamps an index that is too large to the end of the day', () => {
    const moved = moveStop(threeDayBoard(), 'a', 1, 99);
    expect(ids(moved)).toEqual([['b', 'c'], ['d', 'a'], []]);
  });

  it('does not change the board it was given', () => {
    const board = threeDayBoard();
    moveStop(board, 'a', 2, 0);
    expect(ids(board)).toEqual([['a', 'b', 'c'], ['d'], []]);
    expect(board.stale).toBe(false);
    expect(board.days[0][0].locked).toBe(false);
  });

  it('returns the same board when the stop is dropped where it was', () => {
    const board = threeDayBoard();
    expect(moveStop(board, 'b', 0, 1)).toBe(board);
    expect(board.stale).toBe(false);
  });

  it('returns the same board for an unknown stop or a day that does not exist', () => {
    const board = threeDayBoard();
    expect(moveStop(board, 'zzz', 0, 0)).toBe(board);
    expect(moveStop(board, 'a', 3, 0)).toBe(board);
    expect(moveStop(board, 'a', -1, 0)).toBe(board);
  });
});

describe('toggleLock', () => {
  it('locks and unlocks a stop and marks the times as out of date', () => {
    const locked = toggleLock(threeDayBoard(), 'b');
    expect(locked.days[0][1].locked).toBe(true);
    expect(locked.stale).toBe(true);

    const unlocked = toggleLock(locked, 'b');
    expect(unlocked.days[0][1].locked).toBe(false);
    expect(unlocked.stale).toBe(true);
  });
});

describe('lockedStopsOf', () => {
  it('lists locked stops day by day in board order', () => {
    const board = makeBoard([
      [stop('a', true), stop('b'), stop('c', true)],
      [stop('d', true)],
      [],
    ]);
    expect(lockedStopsOf(board)).toEqual([
      { placeId: 'a', day: 1 },
      { placeId: 'c', day: 1 },
      { placeId: 'd', day: 2 },
    ]);
  });

  it('follows a stop to its new day after it was dragged', () => {
    const board = makeBoard([
      [stop('a', true), stop('b'), stop('c', true)],
      [stop('d', true)],
      [],
    ]);
    const moved = moveStop(board, 'c', 1, 0);
    expect(lockedStopsOf(moved)).toEqual([
      { placeId: 'a', day: 1 },
      { placeId: 'c', day: 2 },
      { placeId: 'd', day: 2 },
    ]);
  });
});

describe('buildReoptimizeBody', () => {
  it('sends the itinerary in board order and the locked ids in board order', () => {
    const board = makeBoard([
      [stop('a', true), stop('b'), stop('c', true)],
      [stop('d')],
      [],
    ]);
    // Dragging b to day 3 locks it. Day 1 is now a c, day 3 is b.
    const moved = moveStop(board, 'b', 2, 0);

    const body = buildReoptimizeBody(request, moved);

    expect(body.itinerary.days.map((day) => day.day)).toEqual([1, 2, 3]);
    expect(
      body.itinerary.days.map((day) => day.stops.map((s) => s.placeId)),
    ).toEqual([['a', 'c'], ['d'], ['b']]);
    expect(body.lockedPlaceIds).toEqual(['a', 'c', 'b']);
  });

  it('takes the locks from the board, not from the request', () => {
    const body = buildReoptimizeBody(request, threeDayBoard());
    expect(body.request.lockedStops).toEqual([]);
    expect(body.request.destinationSlug).toBe('kyoto');
    expect(body.lockedPlaceIds).toEqual([]);
  });
});

describe('boardFromItinerary', () => {
  const itinerary: Itinerary = {
    days: [
      {
        day: 2,
        stops: [
          {
            placeId: 'c',
            arriveMinute: 560,
            departMinute: 620,
            travelMinutesFromPrevious: 0,
          },
        ],
      },
      {
        day: 1,
        stops: [
          {
            placeId: 'a',
            arriveMinute: 540,
            departMinute: 600,
            travelMinutesFromPrevious: 0,
          },
          {
            placeId: 'b',
            arriveMinute: 610,
            departMinute: 670,
            travelMinutesFromPrevious: 10,
          },
        ],
      },
    ],
    totalScore: 18,
    totalTravelMinutes: 10,
    dropped: [
      { placeId: 'z', reason: 'closed on every day it could be visited' },
    ],
  };

  it('orders the days, marks locked places and starts with current times', () => {
    const board = boardFromItinerary(itinerary, 'estimate', ['b']);

    expect(ids(board)).toEqual([['a', 'b'], ['c']]);
    expect(board.days[0][1]).toMatchObject({
      placeId: 'b',
      locked: true,
      arriveMinute: 610,
      travelMinutesFromPrevious: 10,
    });
    expect(board.days[0][0].locked).toBe(false);
    expect(board.stale).toBe(false);
    expect(board.travelSource).toBe('estimate');
    expect(board.dropped).toEqual(itinerary.dropped);
    expect(board.totalTravelMinutes).toBe(10);
  });
});

describe('dropTarget', () => {
  it('uses the position of the stop it was dropped on in the same day', () => {
    expect(dropTarget(threeDayBoard(), 'a', 'c', false)).toEqual({
      dayIndex: 0,
      index: 2,
    });
    expect(dropTarget(threeDayBoard(), 'c', 'a', true)).toEqual({
      dayIndex: 0,
      index: 0,
    });
  });

  it('puts the stop before the one it is over in another day, or after when below the middle', () => {
    expect(dropTarget(threeDayBoard(), 'a', 'd', false)).toEqual({
      dayIndex: 1,
      index: 0,
    });
    expect(dropTarget(threeDayBoard(), 'a', 'd', true)).toEqual({
      dayIndex: 1,
      index: 1,
    });
  });

  it('puts the stop at the end of a day area, which can be empty', () => {
    expect(dropTarget(threeDayBoard(), 'a', dayContainerId(2), false)).toEqual({
      dayIndex: 2,
      index: 0,
    });
    expect(dropTarget(threeDayBoard(), 'a', dayContainerId(1), false)).toEqual({
      dayIndex: 1,
      index: 1,
    });
  });

  it('gives nothing for ids that are not on the board', () => {
    expect(dropTarget(threeDayBoard(), 'zzz', 'a', false)).toBeNull();
    expect(dropTarget(threeDayBoard(), 'a', 'zzz', false)).toBeNull();
    expect(
      dropTarget(threeDayBoard(), 'a', dayContainerId(7), false),
    ).toBeNull();
  });

  it('works together with moveStop to drop a stop on an empty day', () => {
    const board = threeDayBoard();
    const target = dropTarget(board, 'b', dayContainerId(2), false);
    const moved = moveStop(board, 'b', target!.dayIndex, target!.index);
    expect(ids(moved)).toEqual([['a', 'c'], ['d'], ['b']]);
  });
});

describe('day area ids', () => {
  it('can be turned into an id and back', () => {
    expect(dayIndexOfContainerId(dayContainerId(3))).toBe(3);
    expect(dayIndexOfContainerId('osm-way-123')).toBeNull();
    expect(dayIndexOfContainerId('day-x')).toBeNull();
  });
});
