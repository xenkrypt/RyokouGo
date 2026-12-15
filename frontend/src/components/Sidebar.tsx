import {
  categorySchema,
  type Category,
  type DestinationSummary,
  type Place,
} from '@ryokougo/shared';
import { CATEGORY_LABELS, PACE_OPTIONS } from '../lib/labels';
import { weekdayName } from '../lib/time';
import type { TripForm } from '../lib/tripForm';
import MustSeePicker from './MustSeePicker';

export type BusyAction = 'plan' | 'reoptimize' | 'save' | 'load';

type Props = {
  form: TripForm;
  onFormChange: (form: TripForm) => void;
  destinations: DestinationSummary[];
  places: Place[];
  problems: string[];
  busy: BusyAction | null;
  hasPlan: boolean;
  // A plan can only be saved while its times are still the server's.
  canSave: boolean;
  saveName: string;
  onSaveNameChange: (name: string) => void;
  onPlan: () => void;
  onReoptimize: () => void;
  onSave: () => void;
};

const inputClass =
  'w-full rounded border border-line bg-surface px-2 py-1.5 text-sm';
const primaryButton =
  'w-full rounded bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:-translate-y-px hover:bg-blue-500 hover:shadow-lg hover:shadow-blue-500/30 disabled:opacity-50';
const secondaryButton =
  'w-full rounded border border-line bg-surface px-3 py-2 text-sm font-medium hover:bg-raised disabled:opacity-50';

export default function Sidebar({
  form,
  onFormChange,
  destinations,
  places,
  problems,
  busy,
  hasPlan,
  canSave,
  saveName,
  onSaveNameChange,
  onPlan,
  onReoptimize,
  onSave,
}: Props) {
  const disabled = busy !== null;

  function toggleInterest(category: Category) {
    const interests = form.interests.includes(category)
      ? form.interests.filter((item) => item !== category)
      : [...form.interests, category];
    onFormChange({ ...form, interests });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (problems.length === 0 && !disabled) onPlan();
      }}
    >
      <div>
        <label htmlFor="destination" className="mb-1 block text-sm font-medium">
          Destination
        </label>
        <select
          id="destination"
          className={inputClass}
          value={form.destinationSlug}
          // Must-see places belong to one destination, so they are cleared.
          onChange={(event) =>
            onFormChange({
              ...form,
              destinationSlug: event.target.value,
              mustSee: [],
            })
          }
        >
          {destinations.length === 0 && <option value="">Loading...</option>}
          {destinations.map((destination) => (
            <option key={destination.slug} value={destination.slug}>
              {destination.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="days" className="mb-1 block text-sm font-medium">
            Days (1 to 5)
          </label>
          <input
            id="days"
            type="number"
            min={1}
            max={5}
            className={inputClass}
            value={form.days}
            onChange={(event) =>
              onFormChange({ ...form, days: Number(event.target.value) })
            }
          />
        </div>
        <div>
          <label
            htmlFor="start-weekday"
            className="mb-1 block text-sm font-medium"
          >
            Trip starts on
          </label>
          <select
            id="start-weekday"
            className={inputClass}
            value={form.startWeekday}
            onChange={(event) =>
              onFormChange({
                ...form,
                startWeekday: Number(event.target.value),
              })
            }
          >
            {[0, 1, 2, 3, 4, 5, 6].map((weekday) => (
              <option key={weekday} value={weekday}>
                {weekdayName(weekday)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="start-time"
            className="mb-1 block text-sm font-medium"
          >
            Start time
          </label>
          <input
            id="start-time"
            type="time"
            className={inputClass}
            value={form.startTime}
            onChange={(event) =>
              onFormChange({ ...form, startTime: event.target.value })
            }
          />
        </div>
        <div>
          <label htmlFor="end-time" className="mb-1 block text-sm font-medium">
            End time
          </label>
          <input
            id="end-time"
            type="time"
            className={inputClass}
            value={form.endTime}
            onChange={(event) =>
              onFormChange({ ...form, endTime: event.target.value })
            }
          />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Interests</legend>
        <div className="space-y-1">
          {categorySchema.options.map((category) => (
            <label key={category} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.interests.includes(category)}
                onChange={() => toggleInterest(category)}
              />
              {CATEGORY_LABELS[category]}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">
          With none selected, every category counts.
        </p>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Pace</legend>
        <div className="flex gap-4">
          {PACE_OPTIONS.map((option) => (
            <label
              key={option.value}
              className="flex items-center gap-1 text-sm"
            >
              <input
                type="radio"
                name="pace"
                value={option.value}
                checked={form.pace === option.value}
                onChange={() => onFormChange({ ...form, pace: option.value })}
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="budget" className="mb-1 block text-sm font-medium">
          Budget per day in JPY (optional)
        </label>
        <input
          id="budget"
          type="number"
          min={0}
          step={1}
          className={inputClass}
          value={form.budget}
          onChange={(event) =>
            onFormChange({ ...form, budget: event.target.value })
          }
        />
      </div>

      <MustSeePicker
        places={places}
        selectedIds={form.mustSee}
        onChange={(mustSee) => onFormChange({ ...form, mustSee })}
      />

      {problems.length > 0 && (
        <ul
          aria-live="polite"
          className="space-y-1 rounded border border-red-800 bg-red-950 p-2 text-sm text-red-200"
        >
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}

      <div className="space-y-2">
        <button
          type="submit"
          className={primaryButton}
          disabled={disabled || problems.length > 0}
        >
          {busy === 'plan' ? 'Planning...' : 'Plan trip'}
        </button>
        <button
          type="button"
          className={secondaryButton}
          disabled={disabled || !hasPlan || problems.length > 0}
          onClick={onReoptimize}
        >
          {busy === 'reoptimize' ? 'Re-optimizing...' : 'Re-optimize'}
        </button>
      </div>

      <div className="space-y-2">
        <label htmlFor="trip-name" className="block text-sm font-medium">
          Trip name (optional)
        </label>
        <input
          id="trip-name"
          type="text"
          maxLength={80}
          className={inputClass}
          value={saveName}
          onChange={(event) => onSaveNameChange(event.target.value)}
        />
        <button
          type="button"
          className={secondaryButton}
          disabled={disabled || !canSave}
          onClick={onSave}
        >
          {busy === 'save' ? 'Saving...' : 'Save trip'}
        </button>
        {hasPlan && !canSave && (
          <p className="text-xs text-muted">
            Re-optimize before saving, so the saved times are correct.
          </p>
        )}
      </div>
    </form>
  );
}
