import type { Category, Pace } from '@ryokougo/shared';

export const CATEGORY_LABELS: Record<Category, string> = {
  temple_shrine: 'Temples and shrines',
  museum: 'Museums',
  park: 'Parks and gardens',
  food: 'Food',
  shopping: 'Shopping',
  landmark: 'Landmarks',
};

export const PACE_OPTIONS: { value: Pace; label: string }[] = [
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'normal', label: 'Normal' },
  { value: 'packed', label: 'Packed' },
];
