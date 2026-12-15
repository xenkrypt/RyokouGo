CREATE TABLE destinations (
  slug text PRIMARY KEY,
  name text NOT NULL,
  country text NOT NULL,
  center_lat double precision NOT NULL,
  center_lng double precision NOT NULL,
  bbox_south double precision NOT NULL,
  bbox_west double precision NOT NULL,
  bbox_north double precision NOT NULL,
  bbox_east double precision NOT NULL
);

CREATE TABLE places (
  id text PRIMARY KEY,
  destination_slug text NOT NULL REFERENCES destinations (slug),
  name text NOT NULL,
  name_ja text,
  category text NOT NULL CHECK (
    category IN ('temple_shrine', 'museum', 'park', 'food', 'shopping', 'landmark')
  ),
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  visit_minutes integer NOT NULL,
  cost_jpy integer NOT NULL,
  popularity integer NOT NULL CHECK (popularity BETWEEN 1 AND 5),
  opening_hours jsonb NOT NULL,
  hours_are_default boolean NOT NULL,
  osm_type text NOT NULL,
  osm_id bigint NOT NULL,
  source text NOT NULL,
  ingested_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, osm_type, osm_id)
);

CREATE INDEX places_destination_slug_idx ON places (destination_slug);
