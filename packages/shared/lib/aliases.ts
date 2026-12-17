/**
 * Alternative names and slang for a substance. Shared by the web and the data
 * pack generator so lists, cards and search agree on every platform.
 */

/** Curated names for one substance (data/aliases.json). */
export type AliasEntry = {
  /** Shown in this order, before the upstream aliases. */
  names?: string[];
  /** Found by the search, never displayed. */
  searchOnly?: string[];
};

/** How many names a substance list row shows. */
export const LIST_ALIAS_LIMIT = 6;

/** "2C-B", "2cb" and "2 c b" are the same name. */
export function aliasKey(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function clean(names: unknown[]): string[] {
  return names
    .filter((name): name is string => typeof name === "string")
    .map((name) => name.replace(/_/g, " ").trim())
    .filter(Boolean);
}

/** Names to display: curated first, then upstream, without repeats of `displayName`. */
export function displayAliases(
  entry: AliasEntry | undefined,
  upstream: unknown[],
  displayName: string
): string[] {
  const searchOnly = new Set((entry?.searchOnly ?? []).map(aliasKey));
  const seen = new Set([aliasKey(displayName)]);
  const curated = clean(entry?.names ?? []);
  // `searchOnly` hides upstream names; a curated name is always shown, even
  // when an alternative spelling of it ("2cb" for "2C-B") is search-only.
  const visible = clean(upstream).filter((name) => !searchOnly.has(aliasKey(name)));
  return [...curated, ...visible].filter((name) => {
    const key = aliasKey(name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Every spelling worth searching for. */
export function searchAliases(entry: AliasEntry | undefined, upstream: unknown[]): string[] {
  return [...new Set(clean([...(entry?.names ?? []), ...(entry?.searchOnly ?? []), ...upstream]))];
}
