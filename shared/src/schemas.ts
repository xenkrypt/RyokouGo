import { z } from 'zod';

export const categorySchema = z.enum([
  'temple_shrine',
  'museum',
  'park',
  'food',
  'shopping',
  'landmark',
]);

export const minuteSchema = z.number().int().min(0).max(1440);

const timeRangeSchema = z.object({
  open: minuteSchema,
  close: minuteSchema,
});

// Seven lists, one per weekday, index 0 is Sunday (same as Date.getDay()).
// An empty list means closed that day. A range that runs past midnight is
// stored as closing at 1440, so the part after midnight is ignored.
export const openingHoursSchema = z.array(z.array(timeRangeSchema)).length(7);

export const placeSchema = z.object({
  id: z.string().min(1),
  destinationSlug: z.string().min(1),
  name: z.string().min(1),
  nameJa: z.string().min(1).nullable(),
  category: categorySchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  visitMinutes: z.number().int().positive(),
  costJpy: z.number().int().min(0),
  popularity: z.number().int().min(1).max(5),
  openingHours: openingHoursSchema,
  hoursAreDefault: z.boolean(),
});

export const destinationSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  country: z.string().min(1),
  center: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  boundingBox: z.object({
    south: z.number().min(-90).max(90),
    west: z.number().min(-180).max(180),
    north: z.number().min(-90).max(90),
    east: z.number().min(-180).max(180),
  }),
});

export const paceSchema = z.enum(['relaxed', 'normal', 'packed']);

export const tripRequestSchema = z
  .object({
    destinationSlug: z.string().min(1),
    days: z.number().int().min(1).max(5),
    // Weekday of day 1, same numbering as OpeningHours (0 = Sunday).
    startWeekday: z.number().int().min(0).max(6),
    startMinute: minuteSchema,
    endMinute: minuteSchema,
    interests: z.array(categorySchema),
    pace: paceSchema,
    budgetPerDayJpy: z.number().int().min(0).optional(),
    mustSee: z.array(z.string()),
    lockedStops: z.array(
      z.object({
        placeId: z.string(),
        day: z.number().int().min(1),
      }),
    ),
  })
  .refine((request) => request.endMinute > request.startMinute, {
    message: 'endMinute must be after startMinute',
    path: ['endMinute'],
  });

const stopSchema = z.object({
  placeId: z.string(),
  arriveMinute: minuteSchema,
  departMinute: minuteSchema,
  travelMinutesFromPrevious: z.number().int().min(0),
});

export const itinerarySchema = z.object({
  days: z.array(
    z.object({
      day: z.number().int().min(1),
      stops: z.array(stopSchema),
    }),
  ),
  totalScore: z.number(),
  totalTravelMinutes: z.number().int().min(0),
  dropped: z.array(
    z.object({
      placeId: z.string(),
      reason: z.string(),
    }),
  ),
});

export type Category = z.infer<typeof categorySchema>;
export type TimeRange = z.infer<typeof timeRangeSchema>;
export type OpeningHours = z.infer<typeof openingHoursSchema>;
export type Place = z.infer<typeof placeSchema>;
export type Destination = z.infer<typeof destinationSchema>;
export type Pace = z.infer<typeof paceSchema>;
export type TripRequest = z.infer<typeof tripRequestSchema>;
export type Itinerary = z.infer<typeof itinerarySchema>;
