import { z } from 'zod';
import {
  categorySchema,
  destinationSchema,
  itinerarySchema,
  minuteSchema,
  paceSchema,
  placeSchema,
  tripRequestSchema,
} from './schemas.js';

// Request bodies and queries.

export const placesQuerySchema = z.object({
  destination: z.string().min(1),
  category: categorySchema.optional(),
});

export const reoptimizeRequestSchema = z.object({
  request: tripRequestSchema,
  itinerary: itinerarySchema,
  lockedPlaceIds: z.array(z.string()),
});

export const saveItineraryRequestSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  request: tripRequestSchema,
  itinerary: itinerarySchema,
});

export const itineraryIdParamsSchema = z.object({
  id: z.uuid(),
});

export const parsePromptRequestSchema = z.object({
  text: z.string().trim().min(1).max(500),
});

// Responses.

export const travelSourceSchema = z.enum(['openrouteservice', 'estimate']);

export const destinationSummarySchema = destinationSchema.extend({
  placeCounts: z.record(categorySchema, z.number().int().min(0)),
});

export const destinationsResponseSchema = z.object({
  destinations: z.array(destinationSummarySchema),
});

export const placesResponseSchema = z.object({
  places: z.array(placeSchema),
});

export const solveResponseSchema = z.object({
  itinerary: itinerarySchema,
  travelSource: travelSourceSchema,
});

export const saveItineraryResponseSchema = z.object({
  id: z.uuid(),
});

export const savedItinerarySchema = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  destinationSlug: z.string(),
  request: tripRequestSchema,
  itinerary: itinerarySchema,
  createdAt: z.string(),
});

// Form values found in a trip description. Every field is optional because the
// parser only reports what the text states. The destinations are the ones the
// data covers, so a new city has to be added here too.
export const parsedConstraintsSchema = z
  .object({
    destinationSlug: z.enum(['tokyo', 'kyoto']),
    days: z.number().int().min(1).max(5),
    interests: z.array(categorySchema).min(1),
    pace: paceSchema,
    budgetPerDayJpy: z.number().int().min(0),
    startMinute: minuteSchema,
    endMinute: minuteSchema,
  })
  .partial();

export const parseSourceSchema = z.enum(['gemini', 'groq', 'regex']);

export const parsePromptResponseSchema = z.object({
  constraints: parsedConstraintsSchema,
  source: parseSourceSchema,
});

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    // Only present for requests that failed validation.
    issues: z
      .array(z.object({ path: z.string(), message: z.string() }))
      .optional(),
  }),
});

export type PlacesQuery = z.infer<typeof placesQuerySchema>;
export type ReoptimizeRequest = z.infer<typeof reoptimizeRequestSchema>;
export type SaveItineraryRequest = z.infer<typeof saveItineraryRequestSchema>;
export type TravelSource = z.infer<typeof travelSourceSchema>;
export type DestinationSummary = z.infer<typeof destinationSummarySchema>;
export type DestinationsResponse = z.infer<typeof destinationsResponseSchema>;
export type PlacesResponse = z.infer<typeof placesResponseSchema>;
export type SolveResponse = z.infer<typeof solveResponseSchema>;
export type SaveItineraryResponse = z.infer<typeof saveItineraryResponseSchema>;
export type SavedItinerary = z.infer<typeof savedItinerarySchema>;
export type ParsePromptRequest = z.infer<typeof parsePromptRequestSchema>;
export type ParsedConstraints = z.infer<typeof parsedConstraintsSchema>;
export type ParseSource = z.infer<typeof parseSourceSchema>;
export type ParsePromptResponse = z.infer<typeof parsePromptResponseSchema>;
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
