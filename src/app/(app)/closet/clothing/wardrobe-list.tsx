"use client";

import { useQueryClient } from "@tanstack/react-query";
import { GripVertical, Shirt } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import type { Brand, Clothing, ClothingType } from "@/generated/prisma/client";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { generateClothingName } from "@/lib/generate-clothing-name";
import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

import { CreateClothingDialog, EditClothingDialog } from "./clothing-dialogs";
import { swatchFor } from "./constants";
import { WARDROBE_GRID } from "./_components/wardrobe-grid";
import { reorderClothing } from "./_data/api";
import { wardrobeKeys } from "./_data/queries";

interface WardrobeListProps {
	brands: Brand[];
	types: (ClothingType & { clothes: Clothing[] })[];
}

const wardrobeZone = (typeName: string): Zone => ({
	kind: "wardrobe",
	ownerId: typeName,
});

/** One controlled group per non-empty type; array order = display order. */
function buildGroups(types: (ClothingType & { clothes: Clothing[] })[]): Record<string, Clothing[]> {
	const groups: Record<string, Clothing[]> = {};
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
		(drop: SortableDrop<Clothing>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (c) => c.order);
			void (async () => {
				try {
					await reorderClothing(drop.id, order);
					toast.success("Reordered");
				} catch {
					toast.error("Could not reorder");
				} finally {
					await invalidateBoard();
				}
			})();
		},
		[invalidateBoard],
	);

	const { groups, props } = useDragBoard<Clothing>({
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

	const [editing, setEditing] = useState<Clothing | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	// Keep the open piece fresh after a save re-syncs the board.
	const editingLive = useMemo(() => (editing ? (types.flatMap((t) => t.clothes).find((c) => c.id === editing.id) ?? editing) : null), [editing, types]);
	const openEditor = useCallback((clothing: Clothing) => {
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
	const firstTile = orderedGroups.map((_, i) => orderedGroups.slice(0, i).reduce((n, g) => n + g.clothes.length, 0));
	return (
		<DragBoard {...props}>
			<DragAnnouncer />
			<div className="flex flex-1 flex-col gap-8">
				{orderedGroups.map((group, groupIndex) => {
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
									WARDROBE_GRID,
									"-m-1.5 rounded-2xl p-1.5 transition-colors duration-(--dur-fast) ease-(--ease-out) data-[drop-target]:bg-brand-subtle/70",
								)}
							>
								{group.clothes.map((clothing, index) => (
									<WardrobeCard key={clothing.id} clothing={clothing} index={index} zone={zone} delay={Math.min(firstTile[groupIndex] + index, 16) * 22} onOpen={openEditor} />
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

function WardrobeCard({
	clothing,
	index,
	zone,
	delay,
	onOpen,
}: {
	clothing: Clothing;
	index: number;
	zone: Zone;
	delay: number;
	onOpen: (clothing: Clothing) => void;
}) {
	const stacked = clothing.quantity > 1;
	const name = generateClothingName(clothing);
	const swatch = swatchFor(clothing.color);

	return (
		<Sortable id={clothing.id} index={index} type="clothing" zone={zone} accept={acceptSameZone(zone)}>
			{({ ref, isDragging, isDropTarget }) => (
				<button
					type="button"
					ref={ref}
					data-testid="wardrobe-card"
					data-name={name}
					aria-label={`Edit ${name}`}
					onClick={() => onOpen(clothing)}
					style={{ animationDelay: `${delay}ms` }}
					className={cn(
						"group/wardrobe card-surface relative flex animate-rise cursor-pointer flex-col overflow-hidden rounded-xl text-left outline-none select-none",
						"transition-[box-shadow,transform,opacity] duration-(--dur-fast) ease-(--ease-out) hover-hover:hover:-translate-y-0.5 hover-hover:hover:shadow-(--shadow-card-hover) focus-visible:shadow-[var(--shadow-card),var(--focus-ring)] active:scale-[0.98]",
						isDragging && "opacity-40",
						isDropTarget && "ring-2 ring-brand/40",
					)}
				>
					<div className="relative aspect-square w-full overflow-hidden bg-[linear-gradient(160deg,var(--brand-subtle),color-mix(in_oklch,var(--brand)_12%,white))]">
						{clothing.imageKey ? (
							// eslint-disable-next-line @next/next/no-img-element
							<img src={imageSrc(clothing.imageKey)} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
						) : (
							<div className="absolute inset-0 grid place-items-center">
								{swatch ? (
									<span
										aria-hidden
										className="size-14 rounded-full shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.18),inset_0_-6px_12px_rgb(0_0_0/0.12),0_6px_16px_-6px_rgb(0_0_0/0.3)] ring-4 ring-white/80"
										style={{ background: swatch }}
									/>
								) : (
									<Shirt aria-hidden className="size-10 text-brand/45" />
								)}
							</div>
						)}
						<GripVertical
							aria-hidden
							className="absolute top-1.5 left-1 size-4 text-foreground/45 opacity-0 transition-opacity duration-(--dur-fast) hover-hover:group-hover/wardrobe:opacity-100"
						/>
						{stacked && (
							<span
								data-testid="quantity-badge"
								className="raised-accent absolute top-2 right-2 rounded-full px-1.5 py-px text-meta font-semibold text-primary-foreground tabular-nums"
							>
								×{clothing.quantity}
							</span>
						)}
					</div>
					<span className="line-clamp-2 px-2.5 pt-2 pb-2.5 text-label">{name}</span>
				</button>
			)}
		</Sortable>
	);
}
