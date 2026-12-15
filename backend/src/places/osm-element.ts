export type OsmTags = Record<string, string>;

// One item from the "elements" list of an Overpass response (queried with "out center tags").
export type OsmElement = {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: OsmTags;
};
