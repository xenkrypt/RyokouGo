// Five colors that stay apart from each other, all dark enough for white text.
const DAY_COLORS = ['#1d4ed8', '#c2410c', '#15803d', '#7e22ce', '#be185d'];

export function dayColor(day: number): string {
  return DAY_COLORS[(day - 1) % DAY_COLORS.length];
}
