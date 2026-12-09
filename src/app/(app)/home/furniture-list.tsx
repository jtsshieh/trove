"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Palette, Shapes, Tag } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { FurnitureKind } from "@/generated/prisma/enums";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { furnitureTileContent } from "@/lib/furniture-tile";
import { cn } from "@/lib/utils";
import { useLinkedItem } from "@/lib/use-linked-item";
import { Tile, TileBadge, useTileListClass } from "@/components/tile";

import type { FurnitureWithOrders } from "./_data/api";
import { reorderFurniture } from "./_data/api";
import { furnitureKeys } from "./_data/queries";
import { CreateFurnitureDialog, EditFurnitureDialog } from "./furniture-dialogs";
import { KIND_META, tabOfKind, type HomeTab } from "./kinds";
import { PlaceBadge } from "@/components/places/place-filter";
import { useItemFilters, type FilterField } from "@/components/filter-menu";
import { swatchFor } from "@/app/(app)/closet/clothing/constants";

const FURNITURE_FILTERS: FilterField<FurnitureWithOrders>[] = [
	{
		key: "type",
		label: "Type",
		icon: <Shapes />,
		value: (g) => g.kind,
		optionLabel: (v) => KIND_META[v as FurnitureKind].plural,
		order: Object.values(FurnitureKind),
	},
	{ key: "brand", label: "Brand", icon: <Tag />, value: (g) => g.brandName },
	{ key: "color", label: "Color", icon: <Palette />, value: (g) => g.color, swatch: (v) => swatchFor(v) },
];

interface FurnitureListProps {
	/** Every Home item, so a piece on this tab can open its parts wherever they're filed. */
	furniture: FurnitureWithOrders[];
	/** The tab being shown: its kinds, in the order their sections show. */
	tab: HomeTab;
}

/** One zone per kind; a drag reorders within its kind. */
const kindZone = (kind: FurnitureKind): Zone => ({ kind: "furnitureKind", ownerId: kind });

/** One controlled group per kind; array order = display order (lexorank). */
function buildGroups(furniture: FurnitureWithOrders[], kinds: readonly FurnitureKind[]): Record<string, FurnitureWithOrders[]> {
	const groups: Record<string, FurnitureWithOrders[]> = {};
	for (const kind of kinds) {
		groups[encodeZone(kindZone(kind))] = sortByRank(
			// A part (a desktop, a cable tray) shows inside the piece it's part of, not on its own.
			furniture.filter((g) => g.kind === kind && !g.forId),
			(g) => g.order,
		);
	}
	return groups;
}

export function FurnitureList({ furniture, tab }: FurnitureListProps) {
	// The tab's items: its own pieces, and the parts of those pieces whatever their kind.
	const onTab = useMemo(() => {
		const byId = new Map(furniture.map((f) => [f.id, f]));
		return furniture.filter((f) => tabOfKind((f.forId && byId.get(f.forId)?.kind) || f.kind).slug === tab.slug);
	}, [furniture, tab]);
	const queryClient = useQueryClient();
	const invalidate = useCallback(
		() =>
			queryClient.invalidateQueries({
				queryKey: furnitureKeys.furniture,
			}),
		[queryClient],
	);

	// Reorder is the only persisted op (cross-kind is blocked by acceptSameZone),
	// so a drop never crosses kind groups. Compute the rank from the item's final
	// neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<FurnitureWithOrders>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (e) => e.order);
			void (async () => {
				try {
					await reorderFurniture(drop.id, order);
				} catch {
					toast.error("Could not reorder");
				} finally {
					await invalidate();
				}
			})();
		},
		[invalidate],
	);

	const { visible, control } = useItemFilters(onTab, FURNITURE_FILTERS, "mb-4");
	const { groups, props } = useDragBoard<FurnitureWithOrders>({
		groups: () => buildGroups(visible, tab.kinds),
		deps: [visible, tab],
		onSortableDrop,
	});

	const tileList = useTileListClass(true);
	const [editing, setEditing] = useState<FurnitureWithOrders | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	// Keep the open item fresh after a save re-syncs the list.
	const editingLive = useMemo(() => (editing ? (furniture.find((g) => g.id === editing.id) ?? editing) : null), [editing, furniture]);
	const openEditor = useCallback((item: FurnitureWithOrders) => {
		setEditing(item);
		setEditOpen(true);
	}, []);
	// Orders links here with ?item= to open one piece, a part or an archived one too.
	useLinkedItem(furniture, openEditor);

	if (onTab.length === 0)
		return (
			<div className="animate-rise flex flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-[color-mix(in_oklch,var(--brand)_30%,transparent)] px-6 py-16 text-center">
				<span className="app-glyph text-brand inline-flex size-12 items-center justify-center rounded-[14px]">
					<tab.icon className="size-6" strokeWidth={1.8} />
				</span>
				<p className="text-heading">Nothing in {tab.name.toLowerCase()} yet</p>
				<CreateFurnitureDialog kind={tab.kinds[0]} />
			</div>
		);

	return (
		<DragBoard {...props}>
			<DragAnnouncer />
			<EditFurnitureDialog
				furniture={editingLive}
				open={editOpen}
				onOpenChange={setEditOpen}
				onOpenPart={(id) => {
					const part = furniture.find((f) => f.id === id);
					if (part) setEditing(part);
				}}
			/>
			<HeaderMeta>
				{onTab.length} {onTab.length === 1 ? "item" : "items"}
			</HeaderMeta>
			{control}
			<div className="flex flex-col gap-8">
				{tab.kinds.map((kind) => {
					const zone = kindZone(kind);
					const items = groups[encodeZone(zone)] ?? [];
					if (items.length === 0) return null;
					const meta = KIND_META[kind];
					return (
						<section key={kind} aria-labelledby={`furniture-kind-${kind}`}>
							<h2 id={`furniture-kind-${kind}`} className="text-heading mb-2.5 flex items-center gap-2 px-1">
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
									<FurnitureCard key={item.id} furniture={item} index={index} zone={zone} onOpen={openEditor} />
								))}
							</DropZone>
						</section>
					);
				})}
			</div>
		</DragBoard>
	);
}

/** One furniture item as the shared Tile: drag to reorder, click (or Enter) to edit. */
function FurnitureCard({
	furniture,
	index,
	zone,
	onOpen,
}: {
	furniture: FurnitureWithOrders;
	index: number;
	zone: Zone;
	onOpen: (furniture: FurnitureWithOrders) => void;
}) {
	const content = furnitureTileContent(furniture);

	return (
		<Sortable id={furniture.id} index={index} type="furniture" zone={zone} accept={acceptSameZone(zone)}>
			{({ ref, handleRef, isDragging, isDropTarget }) => (
				<Tile
					ref={(node) => {
						ref(node);
						handleRef(node);
					}}
					content={content}
					isDragging={isDragging}
					isDropTarget={isDropTarget}
					data-testid="furniture-card"
					data-item-id={furniture.id}
					data-name={content.label}
					role="button"
					tabIndex={0}
					aria-label={`Edit ${content.label}`}
					onClick={() => onOpen(furniture)}
					onKeyDown={(e) => {
						if (e.key === "Enter") onOpen(furniture);
					}}
					className="animate-rise focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] outline-none"
					style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
					badges={
						<>
							<PlaceBadge itemId={furniture.id} />
							{furniture.quantity > 1 && (
								<TileBadge data-testid="quantity-badge" tone="brand">
									×{furniture.quantity}
								</TileBadge>
							)}
						</>
					}
				/>
			)}
		</Sortable>
	);
}
