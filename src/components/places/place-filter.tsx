"use client";

import { TileBadge } from "@/components/tile";
import { useItemPlace, usePlaces } from "@/lib/places";

/**
 * The item's place as a tile badge, left off for the first place (where most
 * things are) so only the exceptions stand out. `itemId` is the item's own
 * record id (a clothing or gear id).
 */
export function PlaceBadge({ itemId }: { itemId: string }) {
	const places = usePlaces();
	const placeId = useItemPlace()(itemId);
	if (!placeId || !places || places[0]?.id === placeId) return null;
	const place = places.find((p) => p.id === placeId);
	if (!place) return null;
	return (
		<TileBadge tone="muted" data-testid="place-badge" title={`Kept at ${place.name}`}>
			{place.name}
		</TileBadge>
	);
}
