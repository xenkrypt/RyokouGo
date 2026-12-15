import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { dayColor } from '../lib/dayColors';

export type MapStop = {
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  day: number;
  // Position in its day, starting at 1.
  order: number;
};

type Props = {
  stops: MapStop[];
  selectedPlaceId: string | null;
  onSelect: (placeId: string) => void;
  // Longitude and latitude of the chosen destination.
  center: [number, number];
  // Changes whenever a plan is made or loaded, so the map fits the stops.
  fitKey: number;
};

// MapLibre 6 finds its worker file next to its own script, which breaks once
// Vite bundles the library, so the worker is given to it by address.
maplibregl.setWorkerUrl(workerUrl);

// OpenFreeMap needs no key. VITE_MAP_STYLE_URL replaces it.
const STYLE_URL =
  import.meta.env.VITE_MAP_STYLE_URL ??
  'https://tiles.openfreemap.org/styles/liberty';
const LINES_SOURCE = 'day-lines';

const NO_LINES = { type: 'FeatureCollection', features: [] } as const;

// MapLibre moves the outer element with its own position and transform, so the
// styled button sits inside it and those two properties are never touched.
function makeMarkerElement(stop: MapStop): {
  element: HTMLDivElement;
  button: HTMLButtonElement;
} {
  const color = dayColor(stop.day);

  const button = document.createElement('button');
  button.type = 'button';
  button.title = stop.name;
  button.setAttribute(
    'aria-label',
    `Day ${stop.day}, stop ${stop.order}: ${stop.name}`,
  );
  button.textContent = String(stop.order);
  Object.assign(button.style, {
    position: 'relative',
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    border: '2px solid white',
    backgroundColor: color,
    color: 'white',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
  });

  // The day number as text as well, so the color is not the only clue.
  const badge = document.createElement('span');
  badge.textContent = String(stop.day);
  Object.assign(badge.style, {
    position: 'absolute',
    top: '-9px',
    left: '-9px',
    width: '15px',
    height: '15px',
    borderRadius: '50%',
    background: 'white',
    color,
    border: `1px solid ${color}`,
    fontSize: '10px',
    lineHeight: '13px',
  });
  button.appendChild(badge);

  const element = document.createElement('div');
  element.appendChild(button);
  return { element, button };
}

export default function MapView({
  stops,
  selectedPlaceId,
  onSelect,
  center,
  fitKey,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new maplibregl.Map({
      container,
      style: STYLE_URL,
      center: [137, 36],
      zoom: 4.5,
    });
    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      'top-right',
    );

    let loaded = false;
    map.on('load', () => {
      loaded = true;
      map.addSource(LINES_SOURCE, { type: 'geojson', data: NO_LINES });
      map.addLayer({
        id: 'day-lines',
        type: 'line',
        source: LINES_SOURCE,
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3,
          'line-dasharray': [2, 2],
          'line-opacity': 0.85,
        },
      });
      setReady(true);
    });
    // Tiles can fail one by one. Only a style that never loaded is a failure.
    map.on('error', () => {
      if (!loaded) setFailed(true);
    });

    // The map is hidden on small screens until its tab is opened.
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(container);

    mapRef.current = map;
    const markers = markersRef.current;
    return () => {
      observer.disconnect();
      markers.clear();
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  // Numbers, not the array, so that a new array with the same values does not
  // move the map back to the center after it was fitted to the stops.
  const [centerLng, centerLat] = center;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.jumpTo({ center: [centerLng, centerLat], zoom: 11 });
  }, [ready, centerLng, centerLat]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    for (const marker of markersRef.current.values()) marker.remove();
    markersRef.current.clear();

    for (const stop of stops) {
      const { element, button } = makeMarkerElement(stop);
      button.addEventListener('click', () => onSelect(stop.placeId));
      const marker = new maplibregl.Marker({ element })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map);
      markersRef.current.set(stop.placeId, marker);
    }

    const days = new Set(stops.map((stop) => stop.day));
    const source = map.getSource(LINES_SOURCE) as maplibregl.GeoJSONSource;
    source.setData({
      type: 'FeatureCollection',
      features: [...days].flatMap((day) => {
        const dayStops = stops.filter((stop) => stop.day === day);
        if (dayStops.length < 2) return [];
        return [
          {
            type: 'Feature' as const,
            properties: { color: dayColor(day) },
            geometry: {
              type: 'LineString' as const,
              coordinates: dayStops.map((stop) => [stop.lng, stop.lat]),
            },
          },
        ];
      }),
    });
  }, [ready, stops, onSelect]);

  useEffect(() => {
    for (const [placeId, marker] of markersRef.current) {
      const element = marker.getElement();
      const button = element.firstElementChild as HTMLElement;
      const selected = placeId === selectedPlaceId;
      button.style.transform = selected ? 'scale(1.3)' : '';
      button.style.boxShadow = selected ? '0 0 0 3px #0f172a' : '';
      // The wrapper is the one MapLibre stacks, so a selected marker goes on top here.
      element.style.zIndex = selected ? '10' : '';
    }
  }, [ready, stops, selectedPlaceId]);

  // Only fitKey starts a fit. Fitting on every change of the stops would move
  // the map under the user while they drag cards around.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || stops.length === 0) return;

    const bounds = new maplibregl.LngLatBounds();
    for (const stop of stops) bounds.extend([stop.lng, stop.lat]);
    map.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 0 });
  }, [ready, fitKey]);

  const days = [...new Set(stops.map((stop) => stop.day))];

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
      {failed && (
        <p
          role="alert"
          className="absolute top-2 left-2 max-w-xs rounded border border-red-300 bg-red-50 p-2 text-sm text-red-900"
        >
          The map could not be loaded. Planning still works without it.
        </p>
      )}
      {days.length > 0 && (
        <div className="absolute bottom-6 left-2 max-w-xs rounded border border-slate-300 bg-white/95 p-2 text-xs">
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {days.map((day) => (
              <li key={day} className="flex items-center gap-1">
                <span
                  className="inline-block h-3 w-3 rounded-full"
                  style={{ backgroundColor: dayColor(day) }}
                />
                Day {day}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-slate-600">
            Dashed lines join the stops of a day in order. They are not routes.
          </p>
        </div>
      )}
    </div>
  );
}
