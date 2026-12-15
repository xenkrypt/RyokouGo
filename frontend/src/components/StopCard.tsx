import type { Place } from '@ryokougo/shared';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { BoardStop } from '../lib/boardState';
import { dayColor } from '../lib/dayColors';
import { CATEGORY_LABELS } from '../lib/labels';
import { formatMinutes } from '../lib/time';

type Props = {
  stop: BoardStop;
  order: number;
  day: number;
  // Undefined while the places of the destination are still loading.
  place: Place | undefined;
  stale: boolean;
  selected: boolean;
  onSelect: (placeId: string) => void;
  onToggleLock: (placeId: string) => void;
};

export default function StopCard({
  stop,
  order,
  day,
  place,
  stale,
  selected,
  onSelect,
  onToggleLock,
}: Props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stop.placeId });

  const name = place?.name ?? 'Loading place';
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
    animationDelay: `${Math.min(order, 8) * 40}ms`,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`relative animate-fade-up rounded border bg-surface p-2 text-sm shadow-sm ${
        selected ? 'border-blue-400 ring-2 ring-blue-400' : 'border-line'
      } ${isDragging ? 'opacity-70' : ''}`}
    >
      <div className="flex items-start gap-2">
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
          style={{ backgroundColor: dayColor(day) }}
        >
          {order}
        </span>
        <button
          type="button"
          onClick={() => onSelect(stop.placeId)}
          aria-current={selected ? 'true' : undefined}
          className="min-w-0 flex-1 text-left"
        >
          <span className="block font-medium">{name}</span>
          {place?.nameJa && (
            <span className="block text-xs text-muted">{place.nameJa}</span>
          )}
        </button>
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          type="button"
          aria-label={`Move ${name}`}
          className="shrink-0 cursor-grab rounded border border-line px-2 py-0.5 text-xs text-ink hover:bg-raised"
        >
          Move
        </button>
      </div>

      <div
        className={`mt-1 ${stale ? 'opacity-40' : ''}`}
        title={stale ? 'Out of date until you re-optimize' : undefined}
      >
        <p>
          {formatMinutes(stop.arriveMinute)} to{' '}
          {formatMinutes(stop.departMinute)}
          {stale && <span className="sr-only"> (out of date)</span>}
        </p>
        {/* The minutes belong to the old order, so they are hidden until re-optimize. */}
        {order > 1 && !stale && (
          <p className="text-xs text-muted">
            {stop.travelMinutesFromPrevious} min travel
          </p>
        )}
      </div>

      <div className="mt-1 flex items-center justify-between">
        <span className="text-xs text-muted">
          {place ? CATEGORY_LABELS[place.category] : ''}
        </span>
        <button
          type="button"
          onClick={() => onToggleLock(stop.placeId)}
          aria-pressed={stop.locked}
          aria-label={`Lock ${name}`}
          className={`rounded border px-2 py-0.5 text-xs ${
            stop.locked
              ? 'border-blue-500 bg-blue-600 text-white'
              : 'border-line bg-surface text-ink hover:bg-raised'
          }`}
        >
          {stop.locked ? 'Locked' : 'Lock'}
        </button>
      </div>
    </li>
  );
}
