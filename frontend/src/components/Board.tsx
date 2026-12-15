import type { Place } from '@ryokougo/shared';
import {
  closestCorners,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import {
  dayIndexOfContainerId,
  dropTarget,
  type Board as BoardData,
} from '../lib/boardState';
import DayColumn from './DayColumn';

type Props = {
  board: BoardData;
  startWeekday: number;
  placesById: Map<string, Place>;
  selectedPlaceId: string | null;
  onSelect: (placeId: string) => void;
  onMove: (placeId: string, dayIndex: number, index: number) => void;
  onToggleLock: (placeId: string) => void;
};

const SOURCE_LABELS = {
  estimate: 'estimated from distance',
  openrouteservice: 'OpenRouteService',
};

export default function Board({
  board,
  startWeekday,
  placesById,
  selectedPlaceId,
  onSelect,
  onMove,
  onToggleLock,
}: Props) {
  // A small drag distance, so that a plain click on a button is not a drag.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const nameOf = (id: string | number) =>
    placesById.get(String(id))?.name ?? 'the stop';

  const describeOver = (id: string | number) => {
    const dayIndex = dayIndexOfContainerId(String(id));
    return dayIndex === null ? nameOf(id) : `day ${dayIndex + 1}`;
  };

  // Screen readers would otherwise read the raw place ids.
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} is over ${describeOver(over.id)}.`
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} was dropped on ${describeOver(over.id)}.`
        : `${nameOf(active.id)} was dropped.`,
    onDragCancel: ({ active }) => `Moving ${nameOf(active.id)} was cancelled.`,
  };

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over) return;

    const draggedRect = active.rect.current.translated;
    const isBelowMiddle =
      draggedRect !== null &&
      draggedRect.top > over.rect.top + over.rect.height / 2;

    const target = dropTarget(
      board,
      String(active.id),
      String(over.id),
      isBelowMiddle,
    );
    if (target) onMove(String(active.id), target.dayIndex, target.index);
  }

  const stopsPerDay = board.days.map((stops) => stops.length).join(', ');

  return (
    <div className="p-3">
      {board.stale && (
        <p
          role="status"
          className="mb-3 animate-slide-down rounded border border-amber-700 bg-amber-950 px-3 py-2 text-sm text-amber-100"
        >
          Changes not applied yet. Times are out of date until you re-optimize.
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragEnd={handleDragEnd}
        accessibility={{ announcements }}
      >
        <div className="flex gap-4 overflow-x-auto pb-3">
          {board.days.map((stops, dayIndex) => (
            <DayColumn
              key={dayIndex}
              dayIndex={dayIndex}
              startWeekday={startWeekday}
              stops={stops}
              placesById={placesById}
              stale={board.stale}
              selectedPlaceId={selectedPlaceId}
              onSelect={onSelect}
              onToggleLock={onToggleLock}
            />
          ))}
        </div>
      </DndContext>

      <p className="mt-2 text-sm text-ink">
        Stops per day: {stopsPerDay}. Total travel: {board.totalTravelMinutes}{' '}
        min{board.stale ? ' (out of date)' : ''}. Travel times:{' '}
        {board.travelSource
          ? SOURCE_LABELS[board.travelSource]
          : 'not recorded for saved trips'}
        .
      </p>

      {board.dropped.length > 0 && (
        <section className="mt-4">
          <h2 className="font-semibold">Could not place</h2>
          <ul className="mt-1 space-y-1 text-sm">
            {board.dropped.map((item) => (
              <li key={item.placeId}>
                <span className="font-medium">
                  {placesById.get(item.placeId)?.name ?? item.placeId}
                </span>
                : {item.reason}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
