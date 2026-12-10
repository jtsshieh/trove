"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Luggage as LuggageIcon, Palette, Tag } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";

import { useItemFilters, type FilterField } from "@/components/filter-menu";
import { swatchFor } from "@/app/(app)/closet/clothing/constants";
import { EmptyState } from "@/components/ui/empty-state";
import { GearCard } from "../_components/gear-card";
import { useTileListClass } from "@/components/tile";
import { luggageTileContent } from "@/lib/packing-gear-tile";
import { reorderLuggage } from "./_data/api";
import { luggageKeys } from "./_data/queries";
import { useLinkedItem } from "@/lib/use-linked-item";

import { CreateLuggageDialog, EditLuggageDialog } from "./luggage-dialogs";
import { type LuggageWithImages } from "@/lib/item-images";

// The luggage library is one self-contained ordered scope; this zone only groups
// the sortables (no cross-zone moves), so a stable synthetic identity is enough.
const LIBRARY_ZONE: Zone = { kind: "closet", ownerId: "luggage-library" };

/** One controlled group; array order = display order. */
function buildGroups(luggage: LuggageWithImages[]): Record<string, LuggageWithImages[]> {
	return {
		[encodeZone(LIBRARY_ZONE)]: sortByRank(luggage, (l) => l.order),
	};
}

const LUGGAGE_FILTERS: FilterField<LuggageWithImages>[] = [
	{ key: "brand", label: "Brand", icon: <Tag />, value: (i) => i.brandName },
	{ key: "color", label: "Color", icon: <Palette />, value: (i) => i.color, swatch: (v) => swatchFor(v) },
];

export function LuggageList({ luggage }: { luggage: LuggageWithImages[] }) {
	const queryClient = useQueryClient();
	const { visible, control } = useItemFilters(luggage, LUGGAGE_FILTERS, "mb-4");

	// Reorder is the only persisted op (single zone). Compute the rank from the
	// piece's final neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<LuggageWithImages>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (l) => l.order);
			void (async () => {
				try {
					await reorderLuggage(drop.id, order);
				} catch {
					toast.error("Could not reorder");
				} finally {
					await queryClient.invalidateQueries({ queryKey: luggageKeys.luggage });
				}
			})();
		},
		[queryClient],
	);

	const { groups, props } = useDragBoard<LuggageWithImages>({
		groups: () => buildGroups(visible),
		deps: [visible],
		onSortableDrop,
	});

	const tileList = useTileListClass(true);
	const [editing, setEditing] = useState<LuggageWithImages | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	const openEditor = useCallback((item: LuggageWithImages) => {
		setEditing(item);
		setEditOpen(true);
	}, []);
	// Find links here with ?item= to open one.
	useLinkedItem(luggage, openEditor);
	const live = editing ? (luggage.find((i) => i.id === editing.id) ?? editing) : null;

	if (luggage.length === 0)
		return (
			<EmptyState
				className="flex-1"
				icon={<LuggageIcon className="text-brand" />}
				title="No luggage yet"
				description="Suitcases, backpacks and duffels you take on trips."
				action={<CreateLuggageDialog />}
			/>
		);

	const ordered = groups[encodeZone(LIBRARY_ZONE)] ?? [];

	return (
		<DragBoard {...props}>
			{control}
			<DragAnnouncer />
			<DropZone zone={LIBRARY_ZONE} accepts={["container"]} className={tileList}>
				{ordered.map((item, index) => (
					<Sortable key={item.id} id={item.id} index={index} type="container" zone={LIBRARY_ZONE} accept={["container"]}>
						{({ ref, isDragging, isDropTarget }) => (
							<GearCard
								cardRef={ref}
								testId="luggage-card"
								itemId={item.id}
								content={luggageTileContent(item)}
								quantity={item.quantity}
								isDragging={isDragging}
								isDropTarget={isDropTarget}
								delay={Math.min(index, 16) * 22}
								onOpen={() => {
									setEditing(item);
									setEditOpen(true);
								}}
							/>
						)}
					</Sortable>
				))}
			</DropZone>
			<EditLuggageDialog luggage={live} open={editOpen} onOpenChange={setEditOpen} />
		</DragBoard>
	);
}
