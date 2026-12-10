"use client";

import { Tile, TileBadge, type TileContent } from "@/components/tile";

/**
 * A piece of packing gear in its library, as the shared Tile: the tile is both
 * the drag source and the button that opens its editor.
 */
export function GearCard({
	cardRef,
	content,
	quantity,
	isDragging,
	isDropTarget,
	delay,
	testId,
	itemId,
	onOpen,
}: {
	cardRef: (node: HTMLElement | null) => void;
	/** What the tile shows: see luggageTileContent / containerTileContent. */
	content: TileContent;
	quantity: number;
	isDragging: boolean;
	isDropTarget?: boolean;
	delay: number;
	testId: string;
	/** Marks the card for a link that opens it (`?item=`). */
	itemId: string;
	onOpen: () => void;
}) {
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
			data-item-id={itemId}
			data-name={name}
			onClick={onOpen}
			onKeyDown={(e) => {
				if (e.key === "Enter") onOpen();
			}}
			style={{ animationDelay: `${delay}ms` }}
			className="animate-rise focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] outline-none"
			badges={
				quantity > 1 && (
					<TileBadge data-testid="quantity-badge" tone="brand">
						×{quantity}
					</TileBadge>
				)
			}
		/>
	);
}
