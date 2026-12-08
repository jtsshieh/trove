"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, GripVertical, Package } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { BathroomNature } from "@/generated/prisma/enums";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { EmptyList } from "@/components/empty-list";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type ItemType, type Zone } from "@/lib/dnd/zone";
import { imageSrc } from "@/lib/images";
import { formatVolume } from "@/lib/units";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants } from "./_data/api";
import { reorderBathroomProduct } from "./_data/api";
import { bathroomKeys } from "./_data/queries";
import { DeleteBathroomProductDialog, EditBathroomProductDialog } from "./bathroom-product-dialogs";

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
					toast.success("Reordered");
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

	if (products.length === 0) return <EmptyList main="No bathroom products yet" sub="Add one with the Add product button in the top right corner." />;

	return (
		<div className="flex flex-col gap-4">
			{typeNames.length > 0 && (
				<div className="flex items-center gap-2">
					<Select
						value={typeFilter}
						onValueChange={(value) => setTypeFilter(value ?? "all")}
						items={[{ value: "all", label: "All types" }, ...typeNames.map((name) => ({ value: name, label: name }))]}
					>
						<SelectTrigger className="w-56">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All types</SelectItem>
							{typeNames.map((name) => (
								<SelectItem key={name} value={name}>
									{name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			)}
			<DragBoard {...props}>
				<DragAnnouncer />
				<div className="flex flex-col gap-8">
					{natures.map((nature) => {
						const zone = natureZone(nature);
						const all = groups[encodeZone(zone)] ?? [];
						const items = typeFilter === "all" ? all : all.filter((p) => p.typeName === typeFilter);
						if (items.length === 0) return null;
						return (
							<div key={nature}>
								<h3 className="mb-2 text-xl font-bold">{nature}</h3>
								<DropZone
									zone={zone}
									accepts={acceptSameZone(zone)}
									className="data-[drop-target]:bg-brand-subtle grid grid-cols-1 gap-2 rounded-xl p-1 transition-colors sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
								>
									{items.map((product) => (
										<BathroomProductCard key={product.id} product={product} index={all.indexOf(product)} zone={zone} />
									))}
								</DropZone>
							</div>
						);
					})}
				</div>
			</DragBoard>
		</div>
	);
}

function BathroomProductCard({ product, index, zone }: { product: BathroomProductWithVariants; index: number; zone: Zone }) {
	const showVolume = product.nature === "Consumable";

	return (
		<Sortable id={product.id} index={index} type={BATHROOM_ITEM} zone={zone} accept={acceptSameZone(zone)}>
			{({ ref, handleRef, isDragging, isDropTarget }) => (
				<div
					ref={(node) => {
						ref(node);
						handleRef(node);
					}}
					data-testid="bathroom-product-card"
					data-name={product.name}
					aria-label={`Drag ${product.name}`}
					className="cursor-grab select-none active:cursor-grabbing"
				>
					<Card className={cn("group/product relative gap-0 overflow-hidden py-0", isDragging && "opacity-50", isDropTarget && "ring-foreground/20 ring-1")}>
						<div className="flex gap-3 p-3">
							<VariantImageCarousel product={product} />
							<div className="flex min-w-0 flex-1 flex-col">
								<div className="flex items-start gap-1">
									<GripVertical className="text-foreground/30 mt-0.5 size-4 shrink-0" />
									<p className="font-heading min-w-0 truncate text-sm leading-snug font-medium">{product.name}</p>
								</div>
								<p className="text-muted-foreground truncate pl-5 text-xs">
									{[product.brandName, product.typeName].filter(Boolean).join(" · ") || product.nature}
								</p>
							</div>
						</div>
						{/* Variants are display-only here; manage them in the Edit dialog. */}
						<ul className="flex flex-col border-t">
							{product.variants.map((variant) => (
								<li key={variant.id} className="flex items-center gap-2 px-3 py-1.5 text-xs">
									{variant.imageKey ? (
										// eslint-disable-next-line @next/next/no-img-element
										<img src={imageSrc(variant.imageKey)} alt="" loading="lazy" className="size-6 shrink-0 rounded object-cover" />
									) : (
										<span className="bg-muted text-muted-foreground grid size-6 shrink-0 place-content-center rounded">
											<Package className="size-3 opacity-40" />
										</span>
									)}
									<span className="min-w-0 truncate">
										{variant.label || "Standard"}
										{showVolume && variant.capacityMl != null && (
											<span className="text-muted-foreground ml-1 tabular-nums">· {formatVolume(variant.capacityMl, "Milliliters")}</span>
										)}
									</span>
								</li>
							))}
						</ul>
						<div className="bg-muted/40 flex items-center justify-between gap-2 border-t px-3 py-2" onPointerDown={(e) => e.stopPropagation()}>
							<DeleteBathroomProductDialog product={product} />
							<EditBathroomProductDialog product={product} />
						</div>
					</Card>
				</div>
			)}
		</Sortable>
	);
}

/**
 * Image carousel for a product card: cycles through the variant photos (falling back
 * to the product photo, then a placeholder). Pointer events are isolated so the prev/
 * next controls don't start a card drag.
 */
function VariantImageCarousel({ product }: { product: BathroomProductWithVariants }) {
	const images = useMemo(() => {
		const variantImages = product.variants.map((v) => v.imageKey).filter((k): k is string => !!k);
		if (variantImages.length > 0) return variantImages;
		return product.imageKey ? [product.imageKey] : [];
	}, [product]);

	const [raw, setRaw] = useState(0);
	const count = images.length;
	const i = count > 0 ? ((raw % count) + count) % count : 0;

	return (
		<div
			className="bg-muted text-muted-foreground relative size-20 shrink-0 overflow-hidden rounded-lg"
			onPointerDown={(e) => count > 1 && e.stopPropagation()}
		>
			{count > 0 ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={imageSrc(images[i])} alt={product.name} loading="lazy" className="size-full object-cover" />
			) : (
				<Package className="absolute inset-0 m-auto size-1/3 opacity-40" />
			)}
			{count > 1 && (
				<>
					<button
						type="button"
						aria-label="Previous photo"
						onClick={() => setRaw(i - 1)}
						className="bg-background/80 hover:bg-background absolute top-1/2 left-0.5 grid size-5 -translate-y-1/2 place-content-center rounded-full shadow-sm"
					>
						<ChevronLeft className="size-3.5" />
					</button>
					<button
						type="button"
						aria-label="Next photo"
						onClick={() => setRaw(i + 1)}
						className="bg-background/80 hover:bg-background absolute top-1/2 right-0.5 grid size-5 -translate-y-1/2 place-content-center rounded-full shadow-sm"
					>
						<ChevronRight className="size-3.5" />
					</button>
					<div className="absolute inset-x-0 bottom-1 flex justify-center gap-1">
						{images.map((key, k) => (
							<span key={key} className={cn("size-1 rounded-full", k === i ? "bg-background" : "bg-background/50")} />
						))}
					</div>
				</>
			)}
		</div>
	);
}
