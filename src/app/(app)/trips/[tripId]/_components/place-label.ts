"use client";

import { useCallback } from "react";

import { useItemPlace, usePlacePaths } from "@/lib/places";

/**
 * Names an offered item with where it's kept ("Hair Dryer · Storage"), for the
 * trip pickers that list items by name. Like PlaceBadge, the first place (where
 * most things are) is left off so only the exceptions stand out.
 */
export function usePlaceLabel() {
	const places = usePlacePaths();
	const placeOf = useItemPlace();
	return useCallback(
		/** `itemId` is the item's own record id; see useItemPlace. */
		(name: string, itemId: string) => {
			const placeId = placeOf(itemId);
			if (!placeId || !places || places[0]?.id === placeId) return name;
			const place = places.find((p) => p.id === placeId);
			return place ? `${name} · ${place.path}` : name;
		},
		[places, placeOf],
	);
}
