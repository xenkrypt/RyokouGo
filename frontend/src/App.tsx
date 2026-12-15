import {
  APP_NAME,
  type DestinationSummary,
  type ParsePromptResponse,
  type TripRequest,
} from '@ryokougo/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getDestinations,
  loadItinerary,
  reoptimize,
  saveItinerary,
  solve,
  watchSlowRequests,
} from './api';
import Board from './components/Board';
import MapView, { type MapStop } from './components/MapView';
import PromptBox from './components/PromptBox';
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
  applyConstraints,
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
  const [slowRequests, setSlowRequests] = useState(0);

  const placesBySlug = usePlaces(
    [form.destinationSlug, trip?.request.destinationSlug ?? ''],
    setError,
  );

  useEffect(
    () => watchSlowRequests((change) => setSlowRequests((n) => n + change)),
    [],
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

  function handleFound(response: ParsePromptResponse) {
    const slugs = destinations.map((item) => item.slug);
    setForm((current) =>
      applyConstraints(current, response.constraints, slugs),
    );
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
      tab === name ? 'border-b-2 border-blue-400 text-blue-400' : 'text-muted'
    }`;

  return (
    <div className="flex h-dvh flex-col bg-page text-ink">
      <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-2">
        <h1 className="text-lg font-semibold">{APP_NAME}</h1>
        <button
          type="button"
          aria-expanded={settingsOpen}
          aria-controls="trip-settings"
          onClick={() => setSettingsOpen((open) => !open)}
          className="rounded border border-line px-3 py-1 text-sm lg:hidden"
        >
          {settingsOpen ? 'Hide trip settings' : 'Show trip settings'}
        </button>
      </header>

      {error && (
        <p
          role="alert"
          className="border-b border-red-800 bg-red-950 px-4 py-2 text-sm animate-slide-down text-red-200"
        >
          {error}
        </p>
      )}
      {slowRequests > 0 && (
        <p
          role="status"
          className="border-b border-amber-700 bg-amber-950 px-4 py-2 text-sm animate-slide-down text-amber-100"
        >
          The server may be waking up. The first request can take a few seconds.
        </p>
      )}
      {message && (
        <p
          role="status"
          className="border-b border-green-700 bg-green-950 px-4 py-2 text-sm animate-slide-down text-green-200"
        >
          {message}
        </p>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside
          id="trip-settings"
          className={`${
            settingsOpen ? 'block' : 'hidden'
          } max-h-[60vh] shrink-0 space-y-6 overflow-y-auto border-b border-line bg-surface p-4 lg:block lg:max-h-none lg:w-80 lg:border-r lg:border-b-0`}
        >
          <PromptBox disabled={busy !== null} onFound={handleFound} />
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
            className="flex border-b border-line bg-surface lg:hidden"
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
                <p className="p-6 text-sm text-muted">
                  No plan yet. Set your constraints and select Plan trip.
                </p>
              )}
            </section>

            <section
              aria-label="Map"
              className={`${
                tab === 'map' ? 'block' : 'hidden'
              } relative min-h-80 min-w-0 flex-[2] border-line lg:block lg:border-l`}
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
