import type { Destination } from '@ryokougo/shared';

// Bounding boxes are rough rectangles. The center is the middle of each box.
export const destinations: Destination[] = [
  {
    slug: 'tokyo',
    name: 'Tokyo',
    country: 'Japan',
    center: { lat: 35.685, lng: 139.735 },
    boundingBox: { south: 35.55, west: 139.55, north: 35.82, east: 139.92 },
  },
  {
    slug: 'kyoto',
    name: 'Kyoto',
    country: 'Japan',
    center: { lat: 35.0, lng: 135.75 },
    boundingBox: { south: 34.9, west: 135.65, north: 35.1, east: 135.85 },
  },
];
