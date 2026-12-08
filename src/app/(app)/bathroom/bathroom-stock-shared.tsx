"use client";

import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";

import type { BathroomNature } from "@/generated/prisma/enums";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants, BathroomUnitWithProduct, BathroomVariantWithStock } from "./_data/api";
import { useAddBathroomBatch, useUseOneBathroomVariant } from "./_data/mutations";
import { ProductGlyph, RollingCount, StepperTrack, variantName } from "./_components/stock-ui";
import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { primaryImageKey } from "@/lib/item-images";

/** Groups live (non-Gone) units by their variant id for O(1) per-variant lookup. */
export function unitsByVariant(units: BathroomUnitWithProduct[]): Map<string, BathroomUnitWithProduct[]> {
	const map = new Map<string, BathroomUnitWithProduct[]>();
	for (const unit of units) {
		const list = map.get(unit.variantId) ?? [];
		list.push(unit);
		map.set(unit.variantId, list);
	}
	return map;
}

/** One segment of a variant's stock: how many, what it's called, and its color. */
export interface StockPart {
	label: string;
	value: number;
	/** Background class for the bar segment and the legend dot. */
	tone: string;
}

/**
 * Where a variant's units are, as a bar split by state with a legend under it, so
 * "3 clean, 1 dirty" reads at a glance. Segments glide to their new widths.
 */
export function StockBar({ parts }: { parts: StockPart[] }) {
	const total = parts.reduce((sum, p) => sum + p.value, 0);
	if (total === 0) return <p className="text-meta text-muted-foreground">None owned</p>;
	return (
		<div className="flex flex-col gap-1.5">
			<div className="recessed flex h-1.5 gap-[2px] overflow-hidden rounded-full">
				{parts.map((p) => (
					<span
						key={p.label}
						className={cn("h-full basis-0 rounded-full transition-[flex-grow] duration-500 ease-(--ease-out)", p.tone, p.value === 0 && "-ml-[2px]")}
						style={{ flexGrow: p.value }}
					/>
				))}
			</div>
			<p className="text-meta text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
				{parts
					.filter((p) => p.value > 0)
					.map((p) => (
						<span key={p.label} className="inline-flex items-center gap-1.5">
							<span className={cn("size-1.5 rounded-full", p.tone)} />
							<span className="text-foreground font-semibold tabular-nums">{p.value}</span> {p.label}
						</span>
					))}
			</p>
		</div>
	);
}

/**
 * A product card for the Appliances and Launderables tabs: the product, how many
 * you own, then per variant its stock bar, a −/+ (remove one / buy one) stepper,
 * and any per-unit rows or bulk controls the tab adds.
 */
export function ProductStockCard({
	product,
	nature,
	index,
	byVariant,
	parts,
	renderUnit,
	variantFooter,
}: {
	product: BathroomProductWithVariants;
	nature: BathroomNature;
	index: number;
	byVariant: Map<string, BathroomUnitWithProduct[]>;
	parts: (variant: BathroomVariantWithStock) => StockPart[];
	// Per-unit rows (appliances). Omit when the tab manages units in bulk instead.
	renderUnit?: (unit: BathroomUnitWithProduct) => ReactNode;
	// Extra controls under a variant (launderable bulk actions).
	variantFooter?: (variant: BathroomVariantWithStock) => ReactNode;
}) {
	const owned = product.variants.reduce((sum, v) => sum + v.stock.onHand, 0);
	const multiVariant = product.variants.length > 1;

	return (
		<section className="card-surface animate-rise overflow-hidden rounded-[16px]" style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}>
			<header className="flex items-center gap-3 px-3.5 pt-3.5 pb-1">
				<ProductGlyph nature={nature} imageKey={primaryImageKey(product)} name={generateBathroomName(product)} className="size-10 rounded-[11px]" />
				<div className="min-w-0 flex-1">
					<h2 className="text-heading truncate">{generateBathroomName(product)}</h2>
					<p className="text-meta text-muted-foreground truncate">{[product.brandName, product.typeName].filter(Boolean).join(" · ") || nature}</p>
				</div>
				<div className="flex shrink-0 flex-col items-end leading-none">
					<RollingCount value={owned} className={cn("text-title", owned === 0 && "text-muted-foreground")} />
					<span className="text-eyebrow text-muted-foreground mt-0.5">owned</span>
				</div>
			</header>
			<div className="flex flex-col">
				{product.variants.map((variant) => {
					const variantUnits = byVariant.get(variant.id) ?? [];
					const { label, volume } = variantName(variant);
					return (
						<div key={variant.id} className="flex flex-col gap-2.5 px-3.5 py-3 not-first:border-t not-first:border-black/[0.06]">
							<div className="flex items-end justify-between gap-3">
								<div className="flex min-w-0 flex-1 flex-col gap-1.5">
									{multiVariant && (
										<p className="text-label truncate">
											{label}
											{volume && <span className="text-muted-foreground ml-1">· {volume}</span>}
										</p>
									)}
									<StockBar parts={parts(variant)} />
								</div>
								<StepperTrack className="shrink-0">
									<RemoveOneButton variantId={variant.id} onHand={variant.stock.onHand} />
									<BuyOneButton variantId={variant.id} />
								</StepperTrack>
							</div>
							{variantFooter?.(variant)}
							{renderUnit && variantUnits.length > 0 && <ul className="-mx-1.5 flex flex-col gap-0.5">{variantUnits.map((unit) => renderUnit(unit))}</ul>}
						</div>
					);
				})}
			</div>
		</section>
	);
}

/** "+ Buy" — acquires a single unit (a batch of 1) of the variant. */
function BuyOneButton({ variantId }: { variantId: string }) {
	const buy = useAddBathroomBatch();
	return (
		<Button size="sm" variant="ghost" className="h-7 pr-2.5 pl-2" loading={buy.isPending} onClick={() => buy.mutate({ variantId, input: { quantity: 1 } })}>
			{!buy.isPending && <Plus />} Buy
		</Button>
	);
}

/** "−" — drops one on-hand unit of the variant (disabled when none left). */
function RemoveOneButton({ variantId, onHand }: { variantId: string; onHand: number }) {
	const removeOne = useUseOneBathroomVariant();
	return (
		<Button
			size="icon-sm"
			variant="ghost"
			className="h-7 w-7"
			disabled={onHand === 0}
			loading={removeOne.isPending}
			onClick={() => removeOne.mutate(variantId)}
			aria-label="Remove one"
			title="Remove one"
		>
			{!removeOne.isPending && <Minus />}
		</Button>
	);
}
