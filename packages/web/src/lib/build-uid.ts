let count = 0;

/**
 * A suffix for element ids, unique across all pages and card fragments of a
 * build (fragments are inserted into other pages). Counted rather than random
 * so that building the same site twice gives the same files: visitors only
 * download pages again, and see a new version, when something changed.
 */
export function buildUid(): string {
  return (count++).toString(36);
}
