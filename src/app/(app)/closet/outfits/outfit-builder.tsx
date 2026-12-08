"use client";

import type { Trip } from "@/generated/prisma/client";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { CalendarPlus, Layers, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import type { ClothingTypeWithClothes } from "@/app/(app)/closet/clothing/_data/api";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";

import { reorderOutfit } from "./_data/api";
import type { OutfitWithItems } from "./_data/fetchers";
import { outfitsQueryOptions } from "./_data/queries";
import { useRegisterOutfitCreate } from "./outfit-actions-context";
import { AssignToDaysDialog } from "./_components/assign-to-days-dialog";
import { DeleteOutfitDialog } from "./_components/delete-outfit-dialog";
import { OutfitEditorDialog } from "./_components/outfit-editor-dialog";
import { OutfitMontage } from "./_components/outfit-montage";
import { primaryImageKey } from "@/lib/item-images";

// The library is one self-contained ordered scope; this zone only groups the
// sortables (no cross-zone moves), so a stable synthetic identity is enough.
const LIBRARY_ZONE: Zone = { kind: "closet", ownerId: "outfit-library" };

/** One controlled group; array order = display order. */
function buildGroups(outfits: OutfitWithItems[]): Record<string, OutfitWithItems[]> {
	return {
		[encodeZone(LIBRARY_ZONE)]: sortByRank(outfits, (o) => o.order),
	};
}

export function OutfitBuilder({ wardrobe, trips }: { wardrobe: ClothingTypeWithClothes[]; trips: Trip[] }) {
	const queryClient = useQueryClient();
	const { data: initialOutfits } = useSuspenseQuery(outfitsQueryOptions);

	const [editorOpen, setEditorOpen] = useState(false);
	const [editing, setEditing] = useState<OutfitWithItems | null>(null);
	const [assigning, setAssigning] = useState<OutfitWithItems | null>(null);
	const [deleting, setDeleting] = useState<OutfitWithItems | null>(null);

	// Reorder is the only persisted op (single zone). Compute the rank from the
	// outfit's final neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<OutfitWithItems>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (o) => o.order);
			void (async () => {
				try {
					await reorderOutfit(drop.id, order);
				} catch {
					toast.error("Could not reorder");
				} finally {
					await queryClient.invalidateQueries({ queryKey: outfitsQueryOptions.queryKey });
				}
			})();
		},
		[queryClient],
	);

	const { groups, props } = useDragBoard<OutfitWithItems>({
		groups: () => buildGroups(initialOutfits),
		deps: [initialOutfits],
		onSortableDrop,
	});

	const ordered = groups[encodeZone(LIBRARY_ZONE)] ?? [];

	function openCreate() {
		setEditing(null);
		setEditorOpen(true);
	}

	// The New outfit button lives in the header and reaches this through context.
	useRegisterOutfitCreate(openCreate);

	function openEdit(outfit: OutfitWithItems) {
		setEditing(outfit);
		setEditorOpen(true);
	}

	return (
		<>
			{ordered.length > 0 && (
				<HeaderMeta>
					{ordered.length} {ordered.length === 1 ? "outfit" : "outfits"}
				</HeaderMeta>
			)}
			{ordered.length === 0 ? (
				<EmptyState
					icon={<Layers className="text-brand" />}
					title="No outfits yet"
					description="Put together a look once, then drop it onto any trip day."
					action={
						<Button onClick={openCreate}>
							<Plus />
							New outfit
						</Button>
					}
					className="flex-1"
				/>
			) : (
				<DragBoard {...props}>
					<DragAnnouncer />
					<DropZone
						zone={LIBRARY_ZONE}
						accepts={["clothing"]}
						className="grid grid-cols-[repeat(auto-fill,minmax(min(170px,calc(50%-6px)),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]"
					>
						{ordered.map((outfit, index) => (
							<Sortable key={outfit.id} id={outfit.id} index={index} type="clothing" zone={LIBRARY_ZONE} accept={["clothing"]}>
								{({ ref, isDragging }) => (
									<OutfitCard
										cardRef={ref}
										isDragging={isDragging}
										outfit={outfit}
										delay={Math.min(index, 12) * 30}
										onEdit={() => openEdit(outfit)}
										onAssign={() => setAssigning(outfit)}
										onDelete={() => setDeleting(outfit)}
									/>
								)}
							</Sortable>
						))}
					</DropZone>
				</DragBoard>
			)}

			<OutfitEditorDialog
				open={editorOpen}
				onOpenChange={setEditorOpen}
				outfit={editing ?? undefined}
				wardrobe={wardrobe}
				onDelete={(outfit) => setDeleting(outfit)}
			/>
			{assigning && <AssignToDaysDialog open onOpenChange={(open) => !open && setAssigning(null)} outfit={assigning} trips={trips} />}
			{deleting && <DeleteOutfitDialog open onOpenChange={(open) => !open && setDeleting(null)} onDeleted={() => setEditorOpen(false)} outfit={deleting} />}
		</>
	);
}

/**
 * An outfit in the library. The card itself is the drag source and the edit
 * button; the ⋯ menu (Add to a trip, Delete) sits beside it rather than inside,
 * so it never starts a drag.
 */
function OutfitCard({
	cardRef,
	isDragging,
	outfit,
	delay,
	onEdit,
	onAssign,
	onDelete,
}: {
	cardRef: (node: HTMLElement | null) => void;
	isDragging: boolean;
	outfit: OutfitWithItems;
	delay: number;
	onEdit: () => void;
	onAssign: () => void;
	onDelete: () => void;
}) {
	const pieceCount = outfit.items.length;
	const types = [...new Set(outfit.items.map((i) => i.clothing.typeName))];

	return (
		<div className="group/outfit relative animate-rise" style={{ animationDelay: `${delay}ms` }} data-testid="outfit-card" data-name={outfit.name}>
			<button
				ref={cardRef}
				type="button"
				onClick={onEdit}
				aria-label={`Edit ${outfit.name}`}
				className={cn(
					"card-surface flex w-full cursor-pointer flex-col overflow-hidden rounded-xl text-left outline-none select-none",
					"transition-[box-shadow,transform,opacity] duration-(--dur-fast) ease-(--ease-out) hover-hover:hover:-translate-y-0.5 hover-hover:hover:shadow-(--shadow-card-hover) focus-visible:shadow-[var(--shadow-card),var(--focus-ring)] active:scale-[0.98]",
					isDragging && "drag-lift",
				)}
			>
				<OutfitMontage
					imageKey={outfit.imageKey}
					pieces={outfit.items.map((i) => ({
						id: i.clothingId,
						imageKey: primaryImageKey(i.clothing),
						color: i.clothing.color,
						colorHex: i.clothing.colorHex,
					}))}
					className="aspect-square w-full"
				/>
				<div className="flex flex-col gap-0.5 px-3 pt-2.5 pb-3">
					<span className="truncate text-heading">{outfit.name}</span>
					<span className="truncate text-meta text-muted-foreground">
						<span className="font-medium text-brand-ink tabular-nums">{pieceCount}</span> {pieceCount === 1 ? "piece" : "pieces"}
						{types.length > 0 && ` · ${types.slice(0, 3).join(", ")}`}
					</span>
				</div>
			</button>

			<div
				className={cn(
					"absolute top-2 right-2 transition-opacity duration-(--dur-fast) ease-(--ease-out) focus-within:opacity-100 has-data-[popup-open]:opacity-100 hover-hover:opacity-0 hover-hover:group-hover/outfit:opacity-100",
					isDragging && "invisible",
				)}
			>
				<DropdownMenu>
					<DropdownMenuTrigger render={<Button variant="outline" size="icon-sm" aria-label={`${outfit.name} actions`} />}>
						<MoreHorizontal />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuItem onClick={onAssign}>
							<CalendarPlus />
							Add to a trip
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem variant="destructive" onClick={onDelete}>
							<Trash2 />
							Delete
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
		</div>
	);
}
