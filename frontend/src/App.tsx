import {
  APP_NAME,
  type DestinationSummary,
  type TripRequest,
} from '@ryokougo/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getDestinations,
  loadItinerary,
  reoptimize,
  saveItinerary,
  solve,
} from './api';
import Board from './components/Board';
import MapView, { type MapStop } from './components/MapView';
import SavedTrips from './components/SavedTrips';
import Sidebar, { type BusyAction } from './components/Sidebar';
import {
  boardFromItinerary,
  buildReoptimizeBody,
  lockedStopsOf,
  moveStop,
  toggleLock,
  toItinerary,
  type Board as BoardData,
} from './lib/boardState';
import {
  addSavedTrip,
  listSavedTrips,
  removeSavedTrip,
  type SavedTripEntry,
} from './lib/savedTrips';
import {
  defaultForm,
  formFromRequest,
  formToRequest,
  validateForm,
  type TripForm,
} from './lib/tripForm';
import { usePlaces } from './usePlaces';

// The request that made the plan stays with it, so saving does not depend on
// what the form says now.
type Trip = { request: TripRequest; board: BoardData };

const MAP_FALLBACK_CENTER: [number, number] = [137, 36];

export default function App() {
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [form, setForm] = useState<TripForm>(() =>
    defaultForm('', new Date().getDay()),
  );
  const [trip, setTrip] = useState<Trip | null>(null);
  const [busy, setBusy] = useState<BusyAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [savedTrips, setSavedTrips] = useState<SavedTripEntry[]>(() =>
    listSavedTrips(),
  );
  const [saveName, setSaveName] = useState('');
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const [tab, setTab] = useState<'board' | 'map'>('board');
  const [settingsOpen, setSettingsOpen] = useState(true);

  const placesBySlug = usePlaces(
    [form.destinationSlug, trip?.request.destinationSlug ?? ''],
    setError,
  );

  useEffect(() => {
    getDestinations()
      .then((list) => {
        setDestinations(list);
        setForm((current) =>
          current.destinationSlug || list.length === 0
            ? current
            : { ...current, destinationSlug: list[0].slug },
        );
      })
      .catch((problem: Error) => setError(problem.message));
  }, []);

  const tripPlaces = placesBySlug[trip?.request.destinationSlug ?? ''];
  const placesById = useMemo(
    () => new Map((tripPlaces ?? []).map((place) => [place.id, place])),
    [tripPlaces],
  );

  const mapStops = useMemo<MapStop[]>(() => {
    if (!trip) return [];
    return trip.board.days.flatMap((stops, dayIndex) =>
      stops.flatMap((stop, index) => {
        const place = placesById.get(stop.placeId);
        if (!place) return [];
        return [
          {
            placeId: place.id,
            name: place.name,
            lat: place.lat,
            lng: place.lng,
            day: dayIndex + 1,
            order: index + 1,
          },
        ];
      }),
    );
  }, [trip, placesById]);

  // The map follows the plan on the board, or the form before there is one.
  const destination = destinations.find(
    (item) =>
      item.slug === (trip?.request.destinationSlug ?? form.destinationSlug),
  );
  const mapCenter: [number, number] = destination
    ? [destination.center.lng, destination.center.lat]
    : MAP_FALLBACK_CENTER;

  const problems = validateForm(form);

  async function run(action: BusyAction, work: () => Promise<void>) {
    setBusy(action);
    setError(null);
    setMessage(null);
    try {
      await work();
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : 'Something went wrong.',
      );
    } finally {
      setBusy(null);
    }
  }

  function showNewPlan(next: Trip) {
    setTrip(next);
    setSelectedPlaceId(null);
    setFitKey((key) => key + 1);
    // On a small screen the settings would hide the plan. Wide screens ignore this.
    setSettingsOpen(false);
  }

  function handlePlan() {
    return run('plan', async () => {
      const request = formToRequest(form);
      const result = await solve(request);
      showNewPlan({
        request,
        board: boardFromItinerary(result.itinerary, result.travelSource, []),
      });
      setTab('board');
    });
  }

  function handleReoptimize() {
    if (!trip) return;
    return run('reoptimize', async () => {
      const body = buildReoptimizeBody(formToRequest(form), trip.board);
      const result = await reoptimize(body);
      showNewPlan({
        // The locks go into the request, so that a saved trip keeps them.
        request: { ...body.request, lockedStops: lockedStopsOf(trip.board) },
        board: boardFromItinerary(
          result.itinerary,
          result.travelSource,
          body.lockedPlaceIds,
        ),
      });
    });
  }

  function handleSave() {
    if (!trip || trip.board.stale) return;
    return run('save', async () => {
      const name = saveName.trim();
      const id = await saveItinerary({
        name: name || undefined,
        request: trip.request,
        itinerary: toItinerary(trip.board),
      });
      setSavedTrips(
        addSavedTrip({
          id,
          name: name || null,
          destinationSlug: trip.request.destinationSlug,
          savedAt: new Date().toISOString(),
        }),
      );
      setSaveName('');
      setMessage('Trip saved.');
    });
  }

  function handleLoad(entry: SavedTripEntry) {
    return run('load', async () => {
      const saved = await loadItinerary(entry.id);
      if (!saved) {
        setSavedTrips(removeSavedTrip(entry.id));
        setError('That trip no longer exists. It was removed from the list.');
        return;
      }
      setForm(formFromRequest(saved.request));
      showNewPlan({
        request: saved.request,
        board: boardFromItinerary(
          saved.itinerary,
          null,
          saved.request.lockedStops.map((stop) => stop.placeId),
        ),
      });
      setTab('board');
    });
  }

  const handleMove = useCallback(
    (placeId: string, dayIndex: number, index: number) =>
      setTrip((current) =>
        current
          ? {
              ...current,
              board: moveStop(current.board, placeId, dayIndex, index),
            }
          : current,
      ),
    [],
  );

  const handleToggleLock = useCallback(
    (placeId: string) =>
      setTrip((current) =>
        current
          ? { ...current, board: toggleLock(current.board, placeId) }
          : current,
      ),
    [],
  );

  const tabClass = (name: 'board' | 'map') =>
    `flex-1 px-3 py-2 text-sm font-medium ${
      tab === name
        ? 'border-b-2 border-blue-700 text-blue-800'
        : 'text-slate-600'
    }`;

  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-300 bg-white px-4 py-2">
        <h1 className="text-lg font-semibold">{APP_NAME}</h1>
        <button
          type="button"
          aria-expanded={settingsOpen}
          aria-controls="trip-settings"
          onClick={() => setSettingsOpen((open) => !open)}
          className="rounded border border-slate-300 px-3 py-1 text-sm lg:hidden"
        >
          {settingsOpen ? 'Hide trip settings' : 'Show trip settings'}
        </button>
      </header>

      {error && (
        <p
          role="alert"
          className="border-b border-red-300 bg-red-50 px-4 py-2 text-sm text-red-900"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="border-b border-green-300 bg-green-50 px-4 py-2 text-sm text-green-900"
        >
          {message}
        </p>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside
          id="trip-settings"
          className={`${
            settingsOpen ? 'block' : 'hidden'
          } max-h-[60vh] shrink-0 space-y-6 overflow-y-auto border-b border-slate-300 bg-white p-4 lg:block lg:max-h-none lg:w-80 lg:border-r lg:border-b-0`}
        >
          <Sidebar
            form={form}
            onFormChange={setForm}
            destinations={destinations}
            places={placesBySlug[form.destinationSlug] ?? []}
            problems={problems}
            busy={busy}
            hasPlan={trip !== null}
            canSave={trip !== null && !trip.board.stale}
            saveName={saveName}
            onSaveNameChange={setSaveName}
            onPlan={handlePlan}
            onReoptimize={handleReoptimize}
            onSave={handleSave}
          />
          <SavedTrips
            entries={savedTrips}
            busy={busy !== null}
            onLoad={handleLoad}
            onRemove={(id) => setSavedTrips(removeSavedTrip(id))}
          />
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            role="tablist"
            className="flex border-b border-slate-300 bg-white lg:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'board'}
              className={tabClass('board')}
              onClick={() => setTab('board')}
            >
              Board
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'map'}
              className={tabClass('map')}
              onClick={() => setTab('map')}
            >
              Map
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <section
              aria-label="Day board"
              className={`${
                tab === 'board' ? 'block' : 'hidden'
              } min-h-0 min-w-0 flex-[3] overflow-auto lg:block`}
            >
              {trip ? (
                <Board
                  board={trip.board}
                  startWeekday={trip.request.startWeekday}
                  placesById={placesById}
                  selectedPlaceId={selectedPlaceId}
                  onSelect={setSelectedPlaceId}
                  onMove={handleMove}
                  onToggleLock={handleToggleLock}
                />
              ) : (
                <p className="p-6 text-sm text-slate-600">
                  No plan yet. Set your constraints and select Plan trip.
                </p>
              )}
            </section>

            <section
              aria-label="Map"
              className={`${
                tab === 'map' ? 'block' : 'hidden'
              } relative min-h-80 min-w-0 flex-[2] border-slate-300 lg:block lg:border-l`}
            >
              <MapView
                stops={mapStops}
                selectedPlaceId={selectedPlaceId}
                onSelect={setSelectedPlaceId}
                center={mapCenter}
                fitKey={fitKey}
              />
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
