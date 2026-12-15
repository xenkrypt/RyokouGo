CREATE TABLE itineraries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  destination_slug text NOT NULL REFERENCES destinations (slug),
  request jsonb NOT NULL,
  itinerary jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
