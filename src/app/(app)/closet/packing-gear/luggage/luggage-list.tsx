"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Luggage as LuggageIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import type { Luggage } from "@/generated/prisma/client";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";

import { EmptyState } from "@/components/ui/empty-state";
import { GearCard } from "../_components/gear-card";
import { GEAR_GRID } from "../_components/gear-grid";
import { reorderLuggage } from "./_data/api";
import { luggageKeys } from "./_data/queries";
import { CreateLuggageDialog, EditLuggageDialog } from "./luggage-dialogs";

// The luggage library is one self-contained ordered scope; this zone only groups
// the sortables (no cross-zone moves), so a stable synthetic identity is enough.
const LIBRARY_ZONE: Zone = { kind: "closet", ownerId: "luggage-library" };

/** One controlled group; array order = display order. */
function buildGroups(luggage: Luggage[]): Record<string, Luggage[]> {
	return {
		[encodeZone(LIBRARY_ZONE)]: sortByRank(luggage, (l) => l.order),
	};
}

export function LuggageList({ luggage }: { luggage: Luggage[] }) {
	const queryClient = useQueryClient();

	// Reorder is the only persisted op (single zone). Compute the rank from the
	// piece's final neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<Luggage>) => {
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

	const { groups, props } = useDragBoard<Luggage>({
		groups: () => buildGroups(luggage),
		deps: [luggage],
		onSortableDrop,
	});

	const [editing, setEditing] = useState<Luggage | null>(null);
	const [editOpen, setEditOpen] = useState(false);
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
			<DragAnnouncer />
			<DropZone zone={LIBRARY_ZONE} accepts={["container"]} className={GEAR_GRID}>
				{ordered.map((item, index) => (
					<Sortable key={item.id} id={item.id} index={index} type="container" zone={LIBRARY_ZONE} accept={["container"]}>
						{({ ref, isDragging }) => (
							<GearCard
								cardRef={ref}
								testId="luggage-card"
								name={item.name}
								imageKey={item.imageKey}
								quantity={item.quantity}
								meta={undefined}
								icon={<LuggageIcon />}
								isDragging={isDragging}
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
