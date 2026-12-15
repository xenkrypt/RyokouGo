import {
  parsedConstraintsSchema,
  type ParsedConstraints,
} from '@ryokougo/shared';

const fieldSchemas = parsedConstraintsSchema.shape;

// Model output is untrusted. Each known field is checked on its own: a field
// that does not fit is dropped, never fixed or clamped, and unknown fields are
// ignored. Returns an empty object when nothing usable is left.
export function cleanModelOutput(raw: unknown): ParsedConstraints {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const values = raw as Record<string, unknown>;

  const kept: Record<string, unknown> = {};
  for (const [name, schema] of Object.entries(fieldSchemas)) {
    const result = schema.safeParse(values[name]);
    if (result.success && result.data !== undefined) kept[name] = result.data;
  }

  // Two times that do not make a day are both dropped.
  const { startMinute, endMinute } = kept;
  if (
    typeof startMinute === 'number' &&
    typeof endMinute === 'number' &&
    endMinute <= startMinute
  ) {
    delete kept.startMinute;
    delete kept.endMinute;
  }

  return parsedConstraintsSchema.parse(kept);
}
