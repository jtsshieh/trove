"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Shapes, Tag } from "lucide-react";
import Link from "next/link";
import { Fragment, useCallback, useMemo, useState } from "react";
import { Tile, useTileListClass } from "@/components/tile";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { useVolumeUnit } from "@/components/volume-unit";
import { toast } from "sonner";

import type { BathroomType } from "@/generated/prisma/client";
import { BathroomCategory } from "@/generated/prisma/enums";

import { useItemFilters, type FilterField } from "@/components/filter-menu";
import { PlaceBadge } from "@/components/places/place-filter";
import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";
import { useLinkedItem } from "@/lib/use-linked-item";

import type { BathroomProductWithVariants } from "./_data/api";
import { reorderBathroomProduct } from "./_data/api";
import { bathroomKeys } from "./_data/queries";
import { NATURE, ShelfEmpty } from "./_components/stock-ui";
import { EditBathroomProductDialog } from "./bathroom-product-dialogs";
import { CATEGORIES, CATEGORY_META, categoryMap, categoryOf, compareTypes, tabHref, type BathroomTab } from "./categories";

type Product = BathroomProductWithVariants;

/** One drag zone per type; products without a type share the "" zone. */
const typeZone = (typeName: string | null): Zone => ({ kind: "bathroomType", ownerId: typeName ?? "" });

const typeLabel = (typeName: string | null) => typeName || "No type";

const BATHROOM_FILTERS: FilterField<Product>[] = [
	{ key: "type", label: "Type", icon: <Shapes />, value: (p) => p.typeName?.trim() || null },
	{ key: "brand", label: "Brand", icon: <Tag />, value: (p) => p.brandName },
];

interface BathroomCatalogListProps {
	products: Product[];
	types: BathroomType[];
	tab: BathroomTab;
}

export function BathroomCatalogList({ products, types, tab }: BathroomCatalogListProps) {
	const queryClient = useQueryClient();
	const categoryByType = useMemo(() => categoryMap(types), [types]);

	// An accessory files with the product it goes with (a toothbrush's dock and
	// brush heads sit right after it), whatever its own type.
	const layout = useMemo(() => {
		const byId = new Map(products.map((p) => [p.id, p]));
		const host = (p: Product) => (p.forId && byId.get(p.forId)) || p;
		const onTab = products.filter((p) => !tab || categoryOf(host(p).typeName, categoryByType) === tab);
		const accessories = new Map<string, Product[]>();
		for (const p of onTab) {
			if (host(p) === p) continue;
			accessories.set(p.forId!, [...(accessories.get(p.forId!) ?? []), p]);
		}
		for (const [id, list] of accessories)
			accessories.set(
				id,
				sortByRank(list, (p) => p.order),
			);
		return { onTab, accessories, isAccessory: (p: Product) => host(p) !== p };
	}, [products, tab, categoryByType]);

	// Type, brand and place filters from the Filter menu. Consumables have no
	// place, so a place filter leaves only appliances and launderables kept there;
	// archived products only show when Place asks for Archived.
	const { visible, control } = useItemFilters(layout.onTab, BATHROOM_FILTERS);
	const visibleIds = useMemo(() => new Set(visible.map((p) => p.id)), [visible]);

	const invalidate = useCallback(() => queryClient.invalidateQueries({ queryKey: bathroomKeys.products }), [queryClient]);

	// Reorder is the only persisted op (cross-type is blocked by acceptSameZone), so
	// a drop never crosses type groups. Compute the rank from the product's final
	// neighbors, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<Product>) => {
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

	// The drag groups hold only the products that stand on their own; their
	// accessories follow them around.
	const { groups, props } = useDragBoard<Product>({
		groups: () => {
			const record: Record<string, Product[]> = {};
			for (const p of layout.onTab) {
				if (layout.isAccessory(p)) continue;
				(record[encodeZone(typeZone(p.typeName))] ??= []).push(p);
			}
			for (const key in record) record[key] = sortByRank(record[key], (p) => p.order);
			return record;
		},
		deps: [layout],
		onSortableDrop,
	});

	// Each category's type names, in display order; no type goes last.
	const sections = useMemo(() => {
		const byCategory = new Map<BathroomCategory, (string | null)[]>();
		for (const p of layout.onTab) {
			if (layout.isAccessory(p)) continue;
			const category = categoryOf(p.typeName, categoryByType);
			const names = byCategory.get(category) ?? [];
			if (!names.includes(p.typeName)) byCategory.set(category, [...names, p.typeName]);
		}
		return CATEGORIES.filter((c) => byCategory.has(c)).map((category) => {
			const compare = compareTypes(category);
			const names = byCategory.get(category)!.sort((a, b) => (a === null ? 1 : b === null ? -1 : compare(a, b)));
			return { category, types: names };
		});
	}, [layout, categoryByType]);

	const tileList = useTileListClass(true);
	// One editor for the whole catalog, opened by clicking a tile (as in the wardrobe).
	const [editingId, setEditingId] = useState<string | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	// Read the live row so the open editor follows saves and re-syncs.
	const editing = useMemo(() => products.find((p) => p.id === editingId) ?? null, [products, editingId]);
	const openEditor = useCallback((product: Product) => {
		setEditingId(product.id);
		setEditOpen(true);
	}, []);
	// Orders links here with ?item= to open one product, archived ones too.
	useLinkedItem(products, openEditor);

	if (products.length === 0) return <ShelfEmpty nature="Consumable" title="Nothing in the bathroom yet" />;
	if (layout.onTab.length === 0) return <ShelfEmpty nature="Consumable" title={`Nothing in ${CATEGORY_META[tab!].name.toLowerCase()} yet`} />;

	const renderType = (typeName: string | null, heading: "h2" | "h3") => {
		const zone = typeZone(typeName);
		const all = groups[encodeZone(zone)] ?? [];
		const count = all.reduce((n, p) => n + (visibleIds.has(p.id) ? 1 : 0) + (layout.accessories.get(p.id) ?? []).filter((a) => visibleIds.has(a.id)).length, 0);
		if (count === 0) return null;
		const Heading = heading;
		const id = `bathroom-type-${encodeURIComponent(typeName ?? "")}`;
		// Where its units are tracked: the board for consumables and appliances, Laundry for towels.
		const states = [...new Map(all.map((p) => [NATURE[p.nature].state.href, NATURE[p.nature].state])).values()];
		let order = 0;
		return (
			<section key={typeName ?? ""} aria-labelledby={id}>
				<div className="mb-2.5 flex items-center gap-2 px-1">
					<Heading id={id} className={cn("flex items-center gap-2", heading === "h2" ? "text-heading" : "text-label font-semibold")}>
						{typeLabel(typeName)}
						<span className="text-meta text-muted-foreground font-normal tabular-nums">{count}</span>
					</Heading>
					{states.map((state) => (
						<Link
							key={state.href}
							href={state.href}
							className="text-label text-brand-ink hover:bg-accent inline-flex items-center gap-0.5 rounded-[7px] py-1 pr-1 pl-2 transition-colors"
						>
							{state.label} <ChevronRight className="size-3.5" />
						</Link>
					))}
				</div>
				<DropZone
					zone={zone}
					accepts={acceptSameZone(zone)}
					className={cn(tileList, "data-[drop-target]:bg-brand/[0.06] -m-1 rounded-[18px] p-1 transition-colors duration-(--dur-fast)")}
				>
					{all.map((product, index) => (
						<Fragment key={product.id}>
							{visibleIds.has(product.id) && <BathroomProductCard product={product} index={index} order={order++} zone={zone} onOpen={openEditor} />}
							{(layout.accessories.get(product.id) ?? [])
								.filter((a) => visibleIds.has(a.id))
								.map((accessory) => (
									<BathroomProductCard key={accessory.id} product={accessory} order={order++} onOpen={openEditor} />
								))}
						</Fragment>
					))}
				</DropZone>
			</section>
		);
	};

	return (
		<div className="flex flex-col gap-6">
			{control}
			<DragBoard {...props}>
				<DragAnnouncer />
				<div className="flex flex-col gap-8">
					{tab
						? sections.flatMap((s) => s.types.map((typeName) => renderType(typeName, "h2")))
						: // All: each category under its own heading, which opens its tab.
							sections.map(({ category, types }) => {
								const groupsShown = types.map((typeName) => renderType(typeName, "h3")).filter(Boolean);
								if (groupsShown.length === 0) return null;
								const meta = CATEGORY_META[category];
								return (
									<section key={category} aria-labelledby={`bathroom-category-${category}`} className="flex flex-col gap-5">
										<h2 id={`bathroom-category-${category}`} className="text-heading border-b border-black/[0.06] px-1 pb-2">
											<Link href={tabHref(category)} className="hover:text-brand-ink inline-flex items-center gap-2 transition-colors">
												<meta.icon className="text-brand size-4" />
												{meta.name}
												<ChevronRight className="text-muted-foreground size-4" />
											</Link>
										</h2>
										{groupsShown}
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
 * opens its editor. An accessory (no `zone`) isn't dragged: it follows the
 * product it goes with.
 */
function BathroomProductCard({
	product,
	index = 0,
	order,
	zone,
	onOpen,
}: {
	product: Product;
	index?: number;
	order: number;
	zone?: Zone;
	onOpen: (product: Product) => void;
}) {
	const unit = useVolumeUnit();
	const name = generateBathroomName(product);

	const tile = (handles?: { ref: (node: HTMLElement | null) => void; isDragging: boolean; isDropTarget: boolean }) => (
		<Tile
			ref={handles?.ref}
			content={bathroomTileContent(product, unit)}
			badges={product.nature !== "Consumable" && <PlaceBadge itemId={product.id} />}
			isDragging={handles?.isDragging}
			isDropTarget={handles?.isDropTarget}
			role="button"
			tabIndex={0}
			data-testid="bathroom-product-card"
			data-item-id={product.id}
			data-name={name}
			aria-label={`Edit ${name}`}
			onClick={() => onOpen(product)}
			onKeyDown={(e) => {
				if (e.key === "Enter") onOpen(product);
			}}
			className="animate-rise focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] outline-none"
			style={{ animationDelay: `${Math.min(order, 10) * 30}ms` }}
		/>
	);

	if (!zone) return tile();
	return (
		<Sortable id={product.id} index={index} type="bathroomProduct" zone={zone} accept={acceptSameZone(zone)}>
			{({ ref, handleRef, isDragging, isDropTarget }) =>
				tile({
					ref: (node) => {
						ref(node);
						handleRef(node);
					},
					isDragging,
					isDropTarget,
				})
			}
		</Sortable>
	);
}
