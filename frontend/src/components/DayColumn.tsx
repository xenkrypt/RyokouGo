import type { Place } from '@ryokougo/shared';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { dayContainerId, type BoardStop } from '../lib/boardState';
import { weekdayName, weekdayOfDay } from '../lib/time';
import StopCard from './StopCard';

type Props = {
  dayIndex: number;
  startWeekday: number;
  stops: BoardStop[];
  placesById: Map<string, Place>;
  stale: boolean;
  selectedPlaceId: string | null;
  onSelect: (placeId: string) => void;
  onToggleLock: (placeId: string) => void;
};

export default function DayColumn({
  dayIndex,
  startWeekday,
  stops,
  placesById,
  stale,
  selectedPlaceId,
  onSelect,
  onToggleLock,
}: Props) {
  const day = dayIndex + 1;
  // The list itself is a drop area, so a stop can be dropped into an empty day.
  const { setNodeRef, isOver } = useDroppable({ id: dayContainerId(dayIndex) });

  return (
    <section aria-label={`Day ${day}`} className="w-64 shrink-0">
      <h2 className="mb-2 flex items-baseline justify-between border-b border-slate-300 pb-1">
        <span className="font-semibold">Day {day}</span>
        <span className="text-sm text-slate-600">
          {weekdayName(weekdayOfDay(startWeekday, day))}
        </span>
      </h2>
      <SortableContext
        items={stops.map((stop) => stop.placeId)}
        strategy={verticalListSortingStrategy}
      >
        <ol
          ref={setNodeRef}
          className={`min-h-28 space-y-2 rounded p-1 ${isOver ? 'bg-blue-50' : ''}`}
        >
          {stops.length === 0 && (
            <li className="rounded border border-dashed border-slate-300 p-3 text-center text-sm text-slate-600">
              No stops. Drop a stop here.
            </li>
          )}
          {stops.map((stop, index) => (
            <StopCard
              key={stop.placeId}
              stop={stop}
              order={index + 1}
              day={day}
              place={placesById.get(stop.placeId)}
              stale={stale}
              selected={selectedPlaceId === stop.placeId}
              onSelect={onSelect}
              onToggleLock={onToggleLock}
            />
          ))}
        </ol>
      </SortableContext>
    </section>
  );
}
