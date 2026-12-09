"use client";

import { Package, X } from "lucide-react";

import { Tile } from "@/components/tile";

import type { LuggageBoard } from "../_data/fetchers";
import { primaryImageKey } from "@/lib/item-images";
import { generatePackingGearName } from "@/lib/packing-gear-tile";

/** A container provision row as it appears on the suitcases board. */
export type BoardContainer = LuggageBoard["containerProvisions"][number];

/** Number of clothing + essential items provisioned into this container. */
export function containerItemCount(cp: BoardContainer): number {
	return cp.clothingProvisions.length + cp.essentialProvisions.length;
}

/**
 * The single draggable container tile, used both loose in the pool and packed
 * inside a suitcase. `dragRef` comes from the dnd Sortable/DragSource (the whole
 * tile is the handle); `onRemove` is only passed when the tile lives inside a
 * suitcase.
 */
export function ContainerChip({
	cp,
	dragRef,
	isDragging,
	onRemove,
}: {
	cp: BoardContainer;
	dragRef?: (node: HTMLElement | null) => void;
	isDragging?: boolean;
	onRemove?: () => void;
}) {
	const count = containerItemCount(cp);

	return (
		<Tile
			ref={dragRef}
			content={{
				title: generatePackingGearName(cp.container),
				subtitle: count === 1 ? "1 item" : `${count} items`,
				imageKey: primaryImageKey(cp.container),
				fallbackIcon: <Package />,
			}}
			isDragging={isDragging}
			aria-label={`Drag ${generatePackingGearName(cp.container)}`}
			actions={
				onRemove && (
					<button
						type="button"
						onClick={onRemove}
						aria-label={`Remove ${generatePackingGearName(cp.container)} from suitcase`}
						className="bg-card/85 text-muted-foreground hover-hover:hover:text-foreground focus-visible:ring-ring flex size-6 shrink-0 items-center justify-center rounded-md shadow-sm backdrop-blur-sm outline-none transition-colors duration-(--dur-fast) focus-visible:ring-2"
					>
						<X className="size-4" />
					</button>
				)
			}
		/>
	);
}
