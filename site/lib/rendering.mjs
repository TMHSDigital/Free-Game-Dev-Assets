/** Small, DOM-independent helpers for incremental catalog rendering. */

/** Return at most the first `limit` entries without changing the source array. */
export function batchEntries(entries, limit) {
  return entries.slice(0, Math.max(0, Math.floor(Number(limit) || 0)));
}

/**
 * The order the page shows entries in: as given, or, with `categories`, group
 * by group in that order. Entries of any other category go last.
 */
export function displayOrder(entries, categories = null) {
  if (!categories) return entries;
  const at = new Map(categories.map((cat, i) => [cat, i]));
  const rank = (e) => at.get(e.category) ?? categories.length;
  return entries.slice().sort((a, b) => rank(a) - rank(b));
}

/** Advance a visible result limit by one batch, never past the result count. */
export function nextBatchLimit(current, total, batchSize) {
  const size = Math.max(1, Math.floor(Number(batchSize) || 1));
  const count = Math.max(0, Math.floor(Number(total) || 0));
  const visible = Math.max(0, Math.floor(Number(current) || 0));
  return Math.min(count, visible + size);
}
