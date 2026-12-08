"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { Tile, useTileListClass } from "@/components/tile";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { useVolumeUnit } from "@/components/volume-unit";
import { toast } from "sonner";

import { BathroomNature } from "@/generated/prisma/enums";

import { FilterChips } from "@/components/filter-chips";
import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type ItemType, type Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants } from "./_data/api";
import { reorderBathroomProduct } from "./_data/api";
import { bathroomKeys } from "./_data/queries";
import { NATURE, ShelfEmpty } from "./_components/stock-ui";
import { EditBathroomProductDialog } from "./bathroom-product-dialogs";

// The shared dnd vocabulary (zone.ts) doesn't yet declare a bathroom item/zone, so
// we tag drags with these casts. The orchestrator adds them to the union; the casts
// keep this slice self-contained and the runtime strings stable + unique per nature.
const BATHROOM_ITEM = "bathroomProduct" as ItemType;

const natureZone = (nature: BathroomNature): Zone => ({
	kind: "bathroomNature" as Zone["kind"],
	ownerId: nature,
});

interface BathroomCatalogListProps {
	products: BathroomProductWithVariants[];
}

/** One controlled group per nature; array order = display order (lexorank). */
function buildGroups(products: BathroomProductWithVariants[]): Record<string, BathroomProductWithVariants[]> {
	const groups: Record<string, BathroomProductWithVariants[]> = {};
	for (const nature of Object.values(BathroomNature)) {
		groups[encodeZone(natureZone(nature))] = sortByRank(
			products.filter((p) => p.nature === nature),
			(p) => p.order,
		);
	}
	return groups;
}

export function BathroomCatalogList({ products }: BathroomCatalogListProps) {
	const queryClient = useQueryClient();
	const [typeFilter, setTypeFilter] = useState<string>("all");

	// The filter offers exactly the types in use, derived from the products
	// themselves (so any product with a type shows up, with no dependency on a
	// separately-synced type list).
	const typeNames = useMemo(
		() => Array.from(new Set(products.map((p) => p.typeName).filter((t): t is string => !!t && t.trim() !== ""))).sort((a, b) => a.localeCompare(b)),
		[products],
	);

	const invalidate = useCallback(() => queryClient.invalidateQueries({ queryKey: bathroomKeys.products }), [queryClient]);

	// Reorder is the only persisted op (cross-nature is blocked by acceptSameZone), so
	// a drop never crosses nature groups. Compute the rank from the product's final
	// neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<BathroomProductWithVariants>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (p) => p.order);
			void (async () => {
				try {
					await reorderBathroomProduct(drop.id, order);
				} catch {
					toast.error("Could not reorder");
				} finally {
					await invalidate();
				}
			})();
		},
		[invalidate],
	);

	const { groups, props } = useDragBoard<BathroomProductWithVariants>({
		groups: () => buildGroups(products),
		deps: [products],
		onSortableDrop,
	});

	const natures = useMemo(() => Object.values(BathroomNature), []);

	const tileList = useTileListClass(true);
	// One editor for the whole catalog, opened by clicking a tile (as in the wardrobe).
	const [editingId, setEditingId] = useState<string | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	// Read the live row so the open editor follows saves and re-syncs.
	const editing = useMemo(() => products.find((p) => p.id === editingId) ?? null, [products, editingId]);
	const openEditor = useCallback((product: BathroomProductWithVariants) => {
		setEditingId(product.id);
		setEditOpen(true);
	}, []);

	if (products.length === 0) return <ShelfEmpty nature="Consumable" title="Nothing in the bathroom yet" />;

	return (
		<div className="flex flex-col gap-6">
			{typeNames.length > 1 && (
				<FilterChips
					label="Filter by type"
					value={typeFilter}
					onValueChange={setTypeFilter}
					options={[
						{ value: "all", label: "All", count: products.length },
						...typeNames.map((t) => ({ value: t, label: t, count: products.filter((p) => p.typeName === t).length })),
					]}
				/>
			)}
			<DragBoard {...props}>
				<DragAnnouncer />
				<div className="flex flex-col gap-8">
					{natures.map((nature) => {
						const zone = natureZone(nature);
						const all = groups[encodeZone(zone)] ?? [];
						const items = typeFilter === "all" ? all : all.filter((p) => p.typeName === typeFilter);
						if (items.length === 0) return null;
						const meta = NATURE[nature];
						return (
							<section key={nature} aria-labelledby={`nature-${nature}`}>
								<div className="mb-2.5 flex items-center gap-2 px-1">
									<h2 id={`nature-${nature}`} className="text-heading flex items-center gap-2">
										<meta.icon className="text-brand size-4" />
										{meta.plural}
										<span className="text-meta text-muted-foreground font-normal tabular-nums">{items.length}</span>
									</h2>
									<Link
										href={meta.href}
										className="text-label text-brand-ink hover:bg-accent inline-flex items-center gap-0.5 rounded-[7px] py-1 pr-1 pl-2 transition-colors"
									>
										Stock <ChevronRight className="size-3.5" />
									</Link>
								</div>
								<DropZone
									zone={zone}
									accepts={acceptSameZone(zone)}
									className={cn(tileList, "data-[drop-target]:bg-brand/[0.06] -m-1 rounded-[18px] p-1 transition-colors duration-(--dur-fast)")}
								>
									{items.map((product, i) => (
										<BathroomProductCard key={product.id} product={product} index={all.indexOf(product)} order={i} zone={zone} onOpen={openEditor} />
									))}
								</DropZone>
							</section>
						);
					})}
				</div>
			</DragBoard>
			<EditBathroomProductDialog product={editing} open={editOpen} onOpenChange={setEditOpen} />
		</div>
	);
}

/**
 * One product as the shared Tile, read like a clothing tile (see
 * bathroomTileContent). The tile is both the drag source and the button that
 * opens its editor.
 */
function BathroomProductCard({
	product,
	index,
	order,
	zone,
	onOpen,
}: {
	product: BathroomProductWithVariants;
	index: number;
	order: number;
	zone: Zone;
	onOpen: (product: BathroomProductWithVariants) => void;
}) {
	const unit = useVolumeUnit();
	const name = generateBathroomName(product);

	return (
		<Sortable id={product.id} index={index} type={BATHROOM_ITEM} zone={zone} accept={acceptSameZone(zone)}>
			{({ ref, handleRef, isDragging, isDropTarget }) => (
				<Tile
					ref={(node) => {
						ref(node);
						handleRef(node);
					}}
					content={bathroomTileContent(product, unit)}
					isDragging={isDragging}
					isDropTarget={isDropTarget}
					role="button"
					tabIndex={0}
					data-testid="bathroom-product-card"
					data-name={name}
					aria-label={`Edit ${name}`}
					onClick={() => onOpen(product)}
					onKeyDown={(e) => {
						if (e.key === "Enter") onOpen(product);
					}}
					className="animate-rise focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] outline-none"
					style={{ animationDelay: `${Math.min(order, 10) * 30}ms` }}
				/>
			)}
		</Sortable>
	);
}
