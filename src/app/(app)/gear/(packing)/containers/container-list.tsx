"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Package, Palette, Tag } from "lucide-react";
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
import { containerTileContent } from "@/lib/packing-gear-tile";
import { reorderContainer } from "./_data/api";
import { containerKeys } from "./_data/queries";
import { useLinkedItem } from "@/lib/use-linked-item";

import { CreateContainerDialog, EditContainerDialog } from "./container-dialogs";
import { type ContainerWithImages } from "@/lib/item-images";

// The container library is one self-contained ordered scope; this zone only groups
// the sortables (no cross-zone moves), so a stable synthetic identity is enough.
const LIBRARY_ZONE: Zone = { kind: "closet", ownerId: "container-library" };

/** One controlled group; array order = display order. */
function buildGroups(containers: ContainerWithImages[]): Record<string, ContainerWithImages[]> {
	return {
		[encodeZone(LIBRARY_ZONE)]: sortByRank(containers, (c) => c.order),
	};
}

const CONTAINER_FILTERS: FilterField<ContainerWithImages>[] = [
	{ key: "brand", label: "Brand", icon: <Tag />, value: (i) => i.brandName },
	{ key: "color", label: "Color", icon: <Palette />, value: (i) => i.color, swatch: (v) => swatchFor(v) },
];

export function ContainerList({ containers }: { containers: ContainerWithImages[] }) {
	const queryClient = useQueryClient();
	const { visible, control } = useItemFilters(containers, CONTAINER_FILTERS, "mb-4");

	// Reorder is the only persisted op (single zone). Compute the rank from the
	// container's final neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<ContainerWithImages>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (c) => c.order);
			void (async () => {
				try {
					await reorderContainer(drop.id, order);
				} catch {
					toast.error("Could not reorder");
				} finally {
					await queryClient.invalidateQueries({ queryKey: containerKeys.all });
				}
			})();
		},
		[queryClient],
	);

	const { groups, props } = useDragBoard<ContainerWithImages>({
		groups: () => buildGroups(visible),
		deps: [visible],
		onSortableDrop,
	});

	const tileList = useTileListClass(true);
	const [editing, setEditing] = useState<ContainerWithImages | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	const openEditor = useCallback((item: ContainerWithImages) => {
		setEditing(item);
		setEditOpen(true);
	}, []);
	// Find links here with ?item= to open one.
	useLinkedItem(containers, openEditor);
	const live = editing ? (containers.find((i) => i.id === editing.id) ?? editing) : null;

	if (containers.length === 0)
		return (
			<EmptyState
				className="flex-1"
				icon={<Package className="text-brand" />}
				title="No containers yet"
				description="Packing cubes, pouches and toiletry bags that go inside your luggage."
				action={<CreateContainerDialog />}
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
								testId="container-card"
								itemId={item.id}
								content={containerTileContent(item)}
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
			<EditContainerDialog container={live} open={editOpen} onOpenChange={setEditOpen} />
		</DragBoard>
	);
}
