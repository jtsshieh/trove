const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/**
 * Sorts rows by `name` the way people read lists: case-insensitive and
 * locale-aware ("apple" next to "Apple", "Item 2" before "Item 10"). SQLite's
 * ORDER BY compares raw bytes, so user-facing name lists sort here instead.
 */
export function sortByName<T extends { name: string }>(rows: T[]): T[] {
	return rows.sort((a, b) => collator.compare(a.name, b.name));
}
