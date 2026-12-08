"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { BathroomNature } from "@/generated/prisma/enums";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type ItemType, type Zone } from "@/lib/dnd/zone";
import { imageSrc } from "@/lib/images";
import { GLIDE, INSTANT } from "@/lib/motion";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants } from "./_data/api";
import { reorderBathroomProduct } from "./_data/api";
import { bathroomKeys } from "./_data/queries";
import { NATURE, ProductGlyph, ShelfEmpty, variantName } from "./_components/stock-ui";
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

	if (products.length === 0) return <ShelfEmpty nature="Consumable" title="Nothing in the bathroom yet" />;

	return (
		<div className="flex flex-col gap-6">
			{typeNames.length > 1 && <TypeChips value={typeFilter} onChange={setTypeFilter} types={typeNames} />}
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
									className="data-[drop-target]:bg-brand/[0.06] -m-1 grid grid-cols-1 gap-3 rounded-[18px] p-1 transition-colors sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
								>
									{items.map((product, i) => (
										<BathroomProductCard key={product.id} product={product} index={all.indexOf(product)} order={i} zone={zone} />
									))}
								</DropZone>
							</section>
						);
					})}
				</div>
			</DragBoard>
		</div>
	);
}

/** Filter by type: a row of chips with a pill that slides to the chosen one. */
function TypeChips({ value, onChange, types }: { value: string; onChange: (value: string) => void; types: string[] }) {
	const reduce = useReducedMotion();
	const options = [{ value: "all", label: "All" }, ...types.map((t) => ({ value: t, label: t }))];
	return (
		<div role="radiogroup" aria-label="Filter by type" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
			{options.map((option) => {
				const active = option.value === value;
				return (
					<button
						key={option.value}
						type="button"
						role="radio"
						aria-checked={active}
						onClick={() => onChange(option.value)}
						className={cn(
							"text-label relative h-7.5 shrink-0 rounded-full px-3 outline-none transition-colors duration-(--dur-fast) focus-visible:shadow-[var(--focus-ring)]",
							active ? "text-brand-ink" : "text-muted-foreground hover:text-foreground hover:bg-black/[0.04]",
						)}
					>
						{active && <motion.span layoutId="type-chip" aria-hidden className="pill absolute inset-0 rounded-full" transition={reduce ? INSTANT : GLIDE} />}
						<span className="relative">{option.label}</span>
					</button>
				);
			})}
		</div>
	);
}

function BathroomProductCard({ product, index, order, zone }: { product: BathroomProductWithVariants; index: number; order: number; zone: Zone }) {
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
					className="animate-rise h-full cursor-grab select-none active:cursor-grabbing"
					style={{ animationDelay: `${Math.min(order, 10) * 30}ms` }}
				>
					<div
						className={cn(
							"card-surface group/product relative flex h-full flex-col gap-3 rounded-[16px] p-3 transition-[box-shadow,opacity,transform] duration-(--dur-fast) hover:shadow-(--shadow-card-hover)",
							isDragging && "opacity-50",
							isDropTarget && "ring-brand/40 ring-2",
						)}
					>
						<div className="flex items-start gap-3">
							<VariantImageCarousel product={product} />
							<div className="flex min-w-0 flex-1 flex-col pt-0.5">
								<p className="text-heading truncate">{product.name}</p>
								<p className="text-meta text-muted-foreground truncate">
									{[product.brandName, product.typeName].filter(Boolean).join(" · ") || product.nature}
								</p>
							</div>
							<div
								className="-mt-1 -mr-1 flex shrink-0 items-center opacity-100 transition-opacity duration-(--dur-fast) sm:opacity-0 sm:group-hover/product:opacity-100 sm:has-[:focus-visible]:opacity-100 sm:has-[[aria-expanded=true]]:opacity-100"
								onPointerDown={(e) => e.stopPropagation()}
							>
								<EditBathroomProductDialog product={product} />
								<DeleteBathroomProductDialog product={product} />
							</div>
						</div>
						{/* Variants are display-only here; manage them in the Edit dialog. */}
						<ul className="mt-auto flex flex-wrap gap-1.5">
							{product.variants.map((variant) => {
								const { label, volume } = variantName(variant.label, variant.capacityMl, showVolume);
								return (
									<li key={variant.id} className="recessed text-meta inline-flex h-6.5 max-w-full items-center gap-1.5 rounded-full pr-2.5 pl-1">
										{variant.imageKey ? (
											// eslint-disable-next-line @next/next/no-img-element
											<img src={imageSrc(variant.imageKey)} alt="" loading="lazy" className="size-4.5 shrink-0 rounded-full object-cover" />
										) : (
											<span className="bg-brand/70 ml-1 size-1.5 shrink-0 rounded-full" />
										)}
										<span className="truncate">
											{label}
											{volume && <span className="text-muted-foreground"> · {volume}</span>}
										</span>
									</li>
								);
							})}
						</ul>
					</div>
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
		<div className="group/photo relative size-14 shrink-0" onPointerDown={(e) => count > 1 && e.stopPropagation()}>
			<ProductGlyph nature={product.nature} imageKey={count > 0 ? images[i] : null} name={product.name} className="size-14 rounded-[13px]" />
			{count > 1 && (
				<>
					<button
						type="button"
						aria-label="Previous photo"
						onClick={() => setRaw(i - 1)}
						className="absolute top-1/2 left-0.5 grid size-5 -translate-y-1/2 place-content-center rounded-full bg-white/85 opacity-0 shadow-sm transition-opacity group-hover/photo:opacity-100 hover:bg-white"
					>
						<ChevronLeft className="size-3.5" />
					</button>
					<button
						type="button"
						aria-label="Next photo"
						onClick={() => setRaw(i + 1)}
						className="absolute top-1/2 right-0.5 grid size-5 -translate-y-1/2 place-content-center rounded-full bg-white/85 opacity-0 shadow-sm transition-opacity group-hover/photo:opacity-100 hover:bg-white"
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
