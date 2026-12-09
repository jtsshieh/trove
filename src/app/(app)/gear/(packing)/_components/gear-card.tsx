"use client";

import { PlaceBadge } from "@/components/places/place-filter";
import { Tile, TileBadge, type TileContent } from "@/components/tile";
import { useItemPlace, usePlaces } from "@/lib/places";

/**
 * A piece of packing gear in its library, as the shared Tile: the tile is both
 * the drag source and the button that opens its editor.
 */
export function GearCard({
	cardRef,
	content,
	quantity,
	itemId,
	isDragging,
	isDropTarget,
	delay,
	testId,
	onOpen,
}: {
	cardRef: (node: HTMLElement | null) => void;
	/** What the tile shows: see luggageTileContent / containerTileContent. */
	content: TileContent;
	quantity: number;
	/** Its own record id, to badge where it's kept when that isn't the first place. */
	itemId: string;
	isDragging: boolean;
	isDropTarget?: boolean;
	delay: number;
	testId: string;
	onOpen: () => void;
}) {
	// Only badge the place when it's not the first, so an empty badge slot never renders.
	const places = usePlaces();
	const placeId = useItemPlace()(itemId);
	const awayFromFirst = !!placeId && !!places && places[0]?.id !== placeId;
	const name = content.label ?? content.title;
	return (
		<Tile
			ref={cardRef}
			content={content}
			isDragging={isDragging}
			isDropTarget={isDropTarget}
			role="button"
			tabIndex={0}
			aria-label={`Edit ${name}`}
			data-testid={testId}
			data-name={name}
			onClick={onOpen}
			onKeyDown={(e) => {
				if (e.key === "Enter") onOpen();
			}}
			style={{ animationDelay: `${delay}ms` }}
			className="animate-rise focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] outline-none"
			badges={
				(awayFromFirst || quantity > 1) && (
					<>
						{awayFromFirst && <PlaceBadge itemId={itemId} />}
						{quantity > 1 && (
							<TileBadge data-testid="quantity-badge" tone="brand">
								×{quantity}
							</TileBadge>
						)}
					</>
				)
			}
		/>
	);
}
