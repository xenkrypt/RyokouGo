import {
  destinationsResponseSchema,
  errorResponseSchema,
  placesResponseSchema,
  saveItineraryResponseSchema,
  savedItinerarySchema,
  solveResponseSchema,
  type DestinationSummary,
  type Place,
  type ReoptimizeRequest,
  type SaveItineraryRequest,
  type SavedItinerary,
  type SolveResponse,
  type TripRequest,
} from '@ryokougo/shared';
import type { z } from 'zod';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

const RATE_LIMIT_MESSAGE =
  'You are sending requests too fast. Wait a minute and try again.';
const UNREACHABLE_MESSAGE =
  'Cannot reach the server. Check that the backend is running.';
const BAD_RESPONSE_MESSAGE =
  'The server sent an answer this app does not understand.';

// Turns the backend's error format into one plain sentence.
async function messageFromErrorResponse(response: Response): Promise<string> {
  if (response.status === 429) return RATE_LIMIT_MESSAGE;

  try {
    const parsed = errorResponseSchema.safeParse(await response.json());
    if (parsed.success) {
      const { message, issues } = parsed.data.error;
      if (!issues || issues.length === 0) return message;

      const details = issues
        .slice(0, 3)
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join('; ');
      return `${message} (${details})`;
    }
  } catch {
    // The body was not JSON. Use the status below.
  }
  return `The server answered with status ${response.status}.`;
}

async function fetchApi(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new Error(UNREACHABLE_MESSAGE);
  }
}

// Returns the response of a successful request, or throws an Error whose
// message can be shown to the user as it is.
async function send(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetchApi(path, init);
  if (!response.ok) throw new Error(await messageFromErrorResponse(response));
  return response;
}

// The shape is checked, so a wrong answer fails here and not somewhere in the UI.
async function readJson<T>(
  response: Response,
  schema: z.ZodType<T>,
): Promise<T> {
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    console.error('Unexpected API response', parsed.error);
    throw new Error(BAD_RESPONSE_MESSAGE);
  }
  return parsed.data;
}

function postJson(body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export async function getDestinations(): Promise<DestinationSummary[]> {
  const response = await send('/destinations');
  return (await readJson(response, destinationsResponseSchema)).destinations;
}

export async function getPlaces(destination: string): Promise<Place[]> {
  const query = new URLSearchParams({ destination });
  const response = await send(`/places?${query}`);
  return (await readJson(response, placesResponseSchema)).places;
}

export async function solve(request: TripRequest): Promise<SolveResponse> {
  const response = await send('/solve', postJson(request));
  return readJson(response, solveResponseSchema);
}

export async function reoptimize(
  body: ReoptimizeRequest,
): Promise<SolveResponse> {
  const response = await send('/reoptimize', postJson(body));
  return readJson(response, solveResponseSchema);
}

// Returns the id of the saved trip.
export async function saveItinerary(
  body: SaveItineraryRequest,
): Promise<string> {
  const response = await send('/itineraries', postJson(body));
  return (await readJson(response, saveItineraryResponseSchema)).id;
}

// Returns null when the server has no trip with this id.
export async function loadItinerary(
  id: string,
): Promise<SavedItinerary | null> {
  const response = await fetchApi(`/itineraries/${encodeURIComponent(id)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(await messageFromErrorResponse(response));
  return readJson(response, savedItinerarySchema);
}
