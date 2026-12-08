"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Shirt } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import type { Brand, ClothingType } from "@/generated/prisma/client";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { FilterChips } from "@/components/filter-chips";
import { Tile, TileBadge, useTileListClass } from "@/components/tile";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { clothingTileContent } from "@/lib/clothing-tile";
import { cn } from "@/lib/utils";

import { CreateClothingDialog, EditClothingDialog } from "./clothing-dialogs";
import { reorderClothing } from "./_data/api";
import { wardrobeKeys } from "./_data/queries";
import type { ClothingWithImages } from "@/lib/item-images";

/** A wardrobe piece: its photos and its brand's mark, for the tile. */
type WardrobePiece = ClothingWithImages & { brand?: { logoKey: string | null } | null };

interface WardrobeListProps {
	brands: Brand[];
	types: (ClothingType & { clothes: ClothingWithImages[] })[];
}

const ALL_TYPES = "__all";

const wardrobeZone = (typeName: string): Zone => ({
	kind: "wardrobe",
	ownerId: typeName,
});

/** One controlled group per non-empty type; array order = display order. */
function buildGroups(types: (ClothingType & { clothes: ClothingWithImages[] })[]): Record<string, ClothingWithImages[]> {
	const groups: Record<string, ClothingWithImages[]> = {};
	for (const type of types) {
		if (type.clothes.length === 0) continue;
		groups[encodeZone(wardrobeZone(type.name))] = sortByRank(type.clothes, (c) => c.order);
	}
	return groups;
}

export function WardrobeList({ brands, types }: WardrobeListProps) {
	const queryClient = useQueryClient();
	const invalidateBoard = useCallback(
		() =>
			queryClient.invalidateQueries({
				queryKey: wardrobeKeys.clothingTypes,
			}),
		[queryClient],
	);

	// Reorder is the only persisted op (cross-category is blocked by acceptSameZone,
	// so a drop never crosses type groups). Compute the rank from the piece's final
	// neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<ClothingWithImages>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (c) => c.order);
			void (async () => {
				try {
					await reorderClothing(drop.id, order);
				} catch {
					toast.error("Could not reorder");
				} finally {
					await invalidateBoard();
				}
			})();
		},
		[invalidateBoard],
	);

	const { groups, props } = useDragBoard<ClothingWithImages>({
		groups: () => buildGroups(types),
		deps: [types],
		onSortableDrop,
	});

	const orderedGroups = useMemo(
		() =>
			types
				.filter((t) => t.clothes.length !== 0)
				.map((t) => ({
					name: t.name,
					clothes: groups[encodeZone(wardrobeZone(t.name))] ?? [],
				})),
		[types, groups],
	);

	// Filter to one clothing type; the chips offer only the types you have pieces of.
	const [typeFilter, setTypeFilter] = useState(ALL_TYPES);
	const typeChips = useMemo(
		() => [
			{ value: ALL_TYPES, label: "All", count: orderedGroups.reduce((n, g) => n + g.clothes.length, 0) },
			...orderedGroups.map((g) => ({ value: g.name, label: g.name, count: g.clothes.length })),
		],
		[orderedGroups],
	);
	const activeType = typeChips.some((c) => c.value === typeFilter) ? typeFilter : ALL_TYPES;
	const shownGroups = activeType === ALL_TYPES ? orderedGroups : orderedGroups.filter((g) => g.name === activeType);

	const tileList = useTileListClass(true);
	const [editing, setEditing] = useState<ClothingWithImages | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	// Keep the open piece fresh after a save re-syncs the board.
	const editingLive = useMemo(() => (editing ? (types.flatMap((t) => t.clothes).find((c) => c.id === editing.id) ?? editing) : null), [editing, types]);
	const openEditor = useCallback((clothing: ClothingWithImages) => {
		setEditing(clothing);
		setEditOpen(true);
	}, []);

	if (orderedGroups.length === 0)
		return (
			<EmptyState
				className="flex-1"
				icon={<Shirt className="text-brand" />}
				title="Your closet is empty"
				description="Add a piece, or drop in a pile of photos with Bulk add."
				action={<CreateClothingDialog brands={brands} types={types} render={<Button />} />}
			/>
		);

	// Cards rise in one after another across the whole closet, capped so a big closet doesn't crawl.
	const firstTile = shownGroups.map((_, i) => shownGroups.slice(0, i).reduce((n, g) => n + g.clothes.length, 0));
	return (
		<DragBoard {...props}>
			<DragAnnouncer />
			<div className="flex flex-1 flex-col gap-8">
				{orderedGroups.length > 1 && (
					<FilterChips label="Clothing type" value={activeType} onValueChange={setTypeFilter} options={typeChips} className="-mb-4" />
				)}
				{shownGroups.map((group, groupIndex) => {
					const zone = wardrobeZone(group.name);
					const count = group.clothes.length;
					return (
						<section key={group.name} aria-labelledby={`wardrobe-${group.name}`} className="flex flex-col gap-3">
							<h2 id={`wardrobe-${group.name}`} className="flex items-center gap-2 text-heading">
								{group.name}
								<span className="rounded-full bg-brand-subtle px-1.5 py-px text-meta font-medium text-brand-ink tabular-nums">{count}</span>
							</h2>
							<DropZone
								zone={zone}
								accepts={acceptSameZone(zone)}
								className={cn(
									tileList,
									"-m-1.5 rounded-2xl p-1.5 transition-colors duration-(--dur-fast) ease-(--ease-out) data-[drop-target]:bg-brand-subtle/70",
								)}
							>
								{group.clothes.map((clothing, index) => (
									<WardrobeCard
										key={clothing.id}
										clothing={clothing}
										index={index}
										zone={zone}
										delay={Math.min(firstTile[groupIndex] + index, 16) * 22}
										onOpen={openEditor}
									/>
								))}
							</DropZone>
						</section>
					);
				})}
			</div>
			<EditClothingDialog clothing={editingLive} brands={brands} types={types} open={editOpen} onOpenChange={setEditOpen} />
		</DragBoard>
	);
}

/** One piece as the shared Tile: drag to reorder, click (or Enter) to edit. */
function WardrobeCard({
	clothing,
	index,
	zone,
	delay,
	onOpen,
}: {
	clothing: WardrobePiece;
	index: number;
	zone: Zone;
	delay: number;
	onOpen: (clothing: ClothingWithImages) => void;
}) {
	const content = clothingTileContent(clothing);
	const name = content.label ?? content.title;
	return (
		<Sortable id={clothing.id} index={index} type="clothing" zone={zone} accept={acceptSameZone(zone)}>
			{({ ref, isDragging, isDropTarget }) => (
				<Tile
					ref={ref}
					content={content}
					isDragging={isDragging}
					isDropTarget={isDropTarget}
					role="button"
					tabIndex={0}
					data-testid="wardrobe-card"
					data-name={name}
					aria-label={`Edit ${name}`}
					onClick={() => onOpen(clothing)}
					onKeyDown={(e) => {
						if (e.key === "Enter") onOpen(clothing);
					}}
					style={{ animationDelay: `${delay}ms` }}
					className="animate-rise focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] outline-none"
					badges={
						<>
							{clothing.inStorage && (
								<TileBadge tone="muted" title="In long-term storage: kept, but left out of trips">
									Stored
								</TileBadge>
							)}
							{clothing.quantity > 1 && (
								<TileBadge data-testid="quantity-badge" tone="brand">
									×{clothing.quantity}
								</TileBadge>
							)}
						</>
					}
				/>
			)}
		</Sortable>
	);
}
