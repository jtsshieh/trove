"use client";

import { Backpack, X } from "lucide-react";
import { TShirt } from "@phosphor-icons/react";

import { Sortable } from "@/components/dnd";
import { ItemDisplay } from "@/components/ui/item-display";
import type { ItemType, Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";

/** A clothing or essential provision, normalized for the board (pool + containers). */
export interface BoardItem {
	id: string;
	type: Extract<ItemType, "clothing" | "essential">;
	name: string;
	imageKey?: string | null;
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
	/** When packed in a container, an explicit unpack-to-pool affordance. */
	onRemove?: () => void;
}) {
	return (
		<Sortable id={item.id} index={index} type={item.type} zone={zone} accept={accept ?? [item.type]}>
			{({ ref, isDragging, isDropTarget }) => (
				<div
					ref={ref}
					data-drop-target={isDropTarget || undefined}
					className={cn(
						"group/tile raised relative flex cursor-grab items-center gap-1 rounded-xl p-1 pr-2 active:cursor-grabbing active:scale-[0.98]",
						"transition-[box-shadow,transform,opacity] duration-(--dur-fast) ease-(--ease-out) hover-hover:hover:shadow-[var(--shadow-raised-hover)]",
						isDragging && "opacity-40",
						isDropTarget && "shadow-[var(--shadow-raised),0_0_0_1.5px_var(--brand)]",
					)}
				>
					<ItemDisplay
						name={item.name}
						imageKey={item.imageKey}
						size="chip"
						fallbackIcon={item.type === "clothing" ? <TShirt className="size-1/2 opacity-40" /> : <Backpack className="size-1/2 opacity-40" />}
						className="min-w-0 flex-1"
					/>
					{onRemove && (
						<button
							type="button"
							onPointerDown={(e) => e.stopPropagation()}
							onClick={onRemove}
							aria-label={`Remove ${item.name} from container`}
							className="text-muted-foreground/60 hover-hover:hover:bg-muted hover-hover:hover:text-foreground focus-visible:ring-ring flex size-6 shrink-0 items-center justify-center rounded-md opacity-0 transition-[color,opacity] duration-[var(--dur-fast)] outline-none group-hover/tile:opacity-100 focus-visible:opacity-100 focus-visible:ring-2"
						>
							<X className="size-4" />
						</button>
					)}
				</div>
			)}
		</Sortable>
	);
}
