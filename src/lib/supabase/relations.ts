/**
 * Supabase relation helpers.
 *
 * PostgREST (and therefore the Supabase JS client) types embedded relations as
 * `T[]` even when the relationship is many-to-one and only ever yields a single
 * row. This forces UI code to defensively check `Array.isArray(...)` everywhere.
 *
 * These helpers centralise that normalisation so pages can treat a to-one
 * relation as `T | null` and a to-many relation as `T[]` without scattering
 * fragile `Array.isArray(x) ? x[0] : x` patches across the codebase.
 *
 * Usage:
 *   const member = unwrapOne(row.members);        // T | null
 *   const lines  = unwrapMany(row.entries);       // T[]
 *   const rows   = normalizeRelation(data, { members: "one", entries: "many" });
 */

/**
 * Collapse a Supabase to-one relation (`T | T[] | null`) to `T | null`.
 * If an array is returned, the first element (or null) is used.
 */
export function unwrapOne<T>(relation: T | T[] | null | undefined): T | null {
  if (relation == null) return null;
  if (Array.isArray(relation)) return relation[0] ?? null;
  return relation;
}

/**
 * Normalise a Supabase to-many relation (`T | T[] | null`) to `T[]`.
 * A single object is wrapped; null/undefined becomes an empty array.
 */
export function unwrapMany<T>(relation: T | T[] | null | undefined): T[] {
  if (relation == null) return [];
  if (Array.isArray(relation)) return relation;
  return [relation];
}

/**
 * Shape describing how each relation key on a row should be normalised.
 */
export type RelationSpec = Record<string, "one" | "many">;

/**
 * Normalise every specified relation key on a single row.
 * Returns a new object; the input row is not mutated.
 */
export function normalizeRow<T extends Record<string, unknown>>(
  row: T,
  spec: RelationSpec,
): T {
  const result = { ...row } as Record<string, unknown>;
  for (const [key, kind] of Object.entries(spec)) {
    if (!(key in result)) continue;
    const value = result[key] as unknown;
    result[key] =
      kind === "one"
        ? unwrapOne(value as unknown)
        : unwrapMany(value as unknown);
  }
  return result as T;
}

/**
 * Normalise the specified relation keys across an array of rows.
 * Safely handles `null`/`undefined` query results (returns `[]`).
 */
export function normalizeRelation<T extends Record<string, unknown>>(
  rows: T[] | null | undefined,
  spec: RelationSpec,
): T[] {
  if (!rows) return [];
  return rows.map((row) => normalizeRow(row, spec));
}
