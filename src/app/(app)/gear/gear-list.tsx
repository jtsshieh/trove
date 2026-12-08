"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Archive, Backpack } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { GearKind } from "@/generated/prisma/enums";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { gearTileContent } from "@/lib/gear-tile";
import { cn } from "@/lib/utils";
import { Tile, TileBadge, useTileListClass } from "@/components/tile";

import type { GearWithOrders } from "./_data/api";
import { reorderGear } from "./_data/api";
import { gearKeys } from "./_data/queries";
import { CreateGearDialog, EditGearDialog } from "./gear-dialogs";
import { KIND_META } from "./kinds";

interface GearListProps {
	gear: GearWithOrders[];
}

/** One zone per kind; a drag reorders within its kind. */
const kindZone = (kind: GearKind): Zone => ({ kind: "gearKind", ownerId: kind });

/** One controlled group per kind; array order = display order (lexorank). */
function buildGroups(gear: GearWithOrders[]): Record<string, GearWithOrders[]> {
	const groups: Record<string, GearWithOrders[]> = {};
	for (const kind of Object.values(GearKind)) {
		groups[encodeZone(kindZone(kind))] = sortByRank(
			gear.filter((g) => g.kind === kind),
			(g) => g.order,
		);
	}
	return groups;
}

export function GearList({ gear }: GearListProps) {
	const queryClient = useQueryClient();
	const invalidate = useCallback(
		() =>
			queryClient.invalidateQueries({
				queryKey: gearKeys.gear,
			}),
		[queryClient],
	);

	// Reorder is the only persisted op (cross-kind is blocked by acceptSameZone),
	// so a drop never crosses kind groups. Compute the rank from the item's final
	// neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<GearWithOrders>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (e) => e.order);
			void (async () => {
				try {
					await reorderGear(drop.id, order);
				} catch {
					toast.error("Could not reorder");
				} finally {
					await invalidate();
				}
			})();
		},
		[invalidate],
	);

	const { groups, props } = useDragBoard<GearWithOrders>({
		groups: () => buildGroups(gear),
		deps: [gear],
		onSortableDrop,
	});

	const tileList = useTileListClass(true);
	const [editing, setEditing] = useState<GearWithOrders | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	// Keep the open item fresh after a save re-syncs the list.
	const editingLive = useMemo(() => (editing ? (gear.find((g) => g.id === editing.id) ?? editing) : null), [editing, gear]);
	const openEditor = useCallback((item: GearWithOrders) => {
		setEditing(item);
		setEditOpen(true);
	}, []);

	if (gear.length === 0)
		return (
			<div className="animate-rise flex flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-[color-mix(in_oklch,var(--brand)_30%,transparent)] px-6 py-16 text-center">
				<span className="app-glyph text-brand inline-flex size-12 items-center justify-center rounded-[14px]">
					<Backpack className="size-6" strokeWidth={1.8} />
				</span>
				<p className="text-heading">No gear yet</p>
				<CreateGearDialog />
			</div>
		);

	return (
		<DragBoard {...props}>
			<DragAnnouncer />
			<EditGearDialog gear={editingLive} open={editOpen} onOpenChange={setEditOpen} />
			<HeaderMeta>
				{gear.length} {gear.length === 1 ? "item" : "items"}
			</HeaderMeta>
			<div className="flex flex-col gap-8">
				{Object.values(GearKind).map((kind) => {
					const zone = kindZone(kind);
					const items = groups[encodeZone(zone)] ?? [];
					if (items.length === 0) return null;
					const meta = KIND_META[kind];
					return (
						<section key={kind} aria-labelledby={`gear-kind-${kind}`}>
							<h2 id={`gear-kind-${kind}`} className="text-heading mb-2.5 flex items-center gap-2 px-1">
								<meta.icon className="text-brand size-4" />
								{meta.plural}
								<span className="text-meta text-muted-foreground font-normal tabular-nums">{items.length}</span>
							</h2>
							<DropZone
								zone={zone}
								accepts={acceptSameZone(zone)}
								className={cn(tileList, "data-[drop-target]:bg-brand/[0.06] -m-1 rounded-[18px] p-1 transition-colors duration-(--dur-fast)")}
							>
								{items.map((item, index) => (
									<GearCard key={item.id} gear={item} index={index} zone={zone} onOpen={openEditor} />
								))}
							</DropZone>
						</section>
					);
				})}
			</div>
		</DragBoard>
	);
}

/** One gear item as the shared Tile: drag to reorder, click (or Enter) to edit. */
function GearCard({ gear, index, zone, onOpen }: { gear: GearWithOrders; index: number; zone: Zone; onOpen: (gear: GearWithOrders) => void }) {
	const content = gearTileContent(gear);

	return (
		<Sortable id={gear.id} index={index} type="gear" zone={zone} accept={acceptSameZone(zone)}>
			{({ ref, handleRef, isDragging, isDropTarget }) => (
				<Tile
					ref={(node) => {
						ref(node);
						handleRef(node);
					}}
					content={content}
					isDragging={isDragging}
					isDropTarget={isDropTarget}
					data-testid="gear-card"
					data-name={content.label}
					role="button"
					tabIndex={0}
					aria-label={`Edit ${content.label}`}
					onClick={() => onOpen(gear)}
					onKeyDown={(e) => {
						if (e.key === "Enter") onOpen(gear);
					}}
					className="animate-rise focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] outline-none"
					style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
					badges={
						<>
							{gear.inStorage && (
								<TileBadge tone="muted" title="In long-term storage" className="inline-flex items-center">
									<Archive className="size-3" />
								</TileBadge>
							)}
							{gear.quantity > 1 && (
								<TileBadge data-testid="quantity-badge" tone="brand">
									×{gear.quantity}
								</TileBadge>
							)}
						</>
					}
				/>
			)}
		</Sortable>
	);
}
