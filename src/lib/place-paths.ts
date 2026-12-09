import type { Place } from "@/generated/prisma/client";

export interface PlacePath {
	id: string;
	name: string;
	/** The full path ("Home › Bedroom › Top drawer"). */
	path: string;
	/** The place itself, then each place it sits in, out to the top ("Top drawer", "Bedroom", "Home"). */
	chain: string[];
	/** Its own icon key, or null for the default (see place-icons). */
	icon: string | null;
	topId: string;
	depth: number;
}

/** Every place's full path, in tree order: each place, then the spots inside it. */
export function placePaths(places: readonly Place[]): PlacePath[] {
	const children = new Map<string | null, Place[]>();
	for (const place of places) children.set(place.parentId, [...(children.get(place.parentId) ?? []), place]);
	const out: PlacePath[] = [];
	const walk = (parentId: string | null, prefix: string, chain: string[]) => {
		for (const place of children.get(parentId) ?? []) {
			const path = prefix ? `${prefix} › ${place.name}` : place.name;
			const own = [place.id, ...chain];
			out.push({ id: place.id, name: place.name, icon: place.icon ?? null, path, chain: own, topId: own[own.length - 1], depth: chain.length });
			walk(place.id, path, own);
		}
	};
	walk(null, "", []);
	return out;
}
