"use client";

import { X } from "lucide-react";

import { Sortable } from "@/components/dnd";
import { Tile, TileBadge, type TileContent } from "@/components/tile";
import type { ItemType, Zone } from "@/lib/dnd/zone";

/** A clothing or essential provision, normalized for the board (pool + containers). */
export interface BoardItem {
	id: string;
	type: Extract<ItemType, "clothing" | "essential">;
	/** The full name, for test hooks and labels. */
	name: string;
	content: TileContent;
}

/**
 * The one draggable tile for any provision on the containers board. It is a
 * Sortable (reorder + drop target) inside its zone; the whole tile is the grab
 * handle so dragging from anywhere on it feels direct.
 */
export function ProvisionTile({
	item,
	index,
	zone,
	accept,
	count = 1,
	countTestId = "stack-count",
	onRemove,
}: {
	item: BoardItem;
	index: number;
	zone: Zone;
	/**
	 * Which item types this tile accepts as a reorder neighbor. Defaults to the
	 * item's own type (so a single-type container tile only reorders with its kind);
	 * the mixed Unassigned pool / containerless card pass both so clothing and
	 * essentials reorder freely past each other.
	 */
	accept?: Extract<ItemType, "clothing" | "essential">[];
	/** Identical clothing stacked into this one tile. */
	count?: number;
	countTestId?: string;
	/** When packed in a container, an explicit unpack-to-pool affordance. */
	onRemove?: () => void;
}) {
	return (
		<Sortable id={item.id} index={index} type={item.type} zone={zone} accept={accept ?? [item.type]}>
			{({ ref, isDragging, isDropTarget }) => (
				<Tile
					ref={ref}
					content={item.content}
					isDragging={isDragging}
					isDropTarget={isDropTarget}
					data-drop-target={isDropTarget || undefined}
					badges={
						count > 1 && (
							<TileBadge tone="brand" data-testid={countTestId} title={`${count} units`}>
								×{count}
							</TileBadge>
						)
					}
					actions={
						onRemove && (
							<button
								type="button"
								onClick={onRemove}
								aria-label={`Remove ${item.name} from container`}
								className="bg-card/85 text-muted-foreground hover-hover:hover:text-foreground focus-visible:ring-ring flex size-6 shrink-0 items-center justify-center rounded-md shadow-sm backdrop-blur-sm outline-none transition-colors duration-(--dur-fast) focus-visible:ring-2"
							>
								<X className="size-4" />
							</button>
						)
					}
				/>
			)}
		</Sortable>
	);
}
