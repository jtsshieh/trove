"use client";

import { Droplets, Shapes, Tag, WashingMachine } from "lucide-react";
import { useState, type ReactNode } from "react";

import { HeaderMeta } from "@/components/app-shell/header-slots";
import { useItemFilters, type FilterField } from "@/components/filter-menu";
import { Button } from "@/components/ui/button";

import type { BathroomProductWithVariants, BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import { useBulkMarkBathroomUnits } from "@/app/(app)/bathroom/_data/mutations";
import { ShelfEmpty } from "@/app/(app)/bathroom/_components/stock-ui";

import { AddInBathroom } from "../_components/add-in-bathroom";
import { ProductStockCard } from "./product-stock-card";

const DIRTY = "bg-[oklch(0.72_0.15_70)]";

const LAUNDERABLE_FILTERS: FilterField<BathroomProductWithVariants>[] = [
	{ key: "type", label: "Type", icon: <Shapes />, value: (p) => p.typeName?.trim() || null },
	{ key: "brand", label: "Brand", icon: <Tag />, value: (p) => p.brandName },
];

/**
 * Towels and the rest of the laundry. Per variant: clean / in use / dirty on one
 * bar, a −/+ to drop or buy one, and the laundry cycle in bulk (towels are
 * interchangeable, so you mark several dirty or wash several at once rather than
 * one by one).
 */
export function LaundryList({ products }: { products: BathroomProductWithVariants[] }) {
	const { visible, control } = useItemFilters(products, LAUNDERABLE_FILTERS, "mb-4", { places: true });
	if (products.length === 0) return <ShelfEmpty nature="Launderable" title="No towels or other launderables yet" action={<AddInBathroom />} />;

	const dirty = visible.flatMap((p) => p.variants).reduce((sum, v) => sum + v.stock.dirty, 0);

	return (
		<>
			{dirty > 0 && <HeaderMeta>{dirty} to wash</HeaderMeta>}
			{control}
			<div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
				{visible.map((product, i) => (
					<ProductStockCard
						key={product.id}
						index={i}
						nature="Launderable"
						product={product}
						parts={(variant) => [
							{ label: "clean", value: variant.stock.inStock, tone: "bg-brand" },
							{ label: "in use", value: variant.stock.inUse, tone: "bg-brand/45" },
							{ label: "dirty", value: variant.stock.dirty, tone: DIRTY },
						]}
						variantFooter={(variant) => <LaundryControls variant={variant} />}
					/>
				))}
			</div>
		</>
	);
}

function LaundryControls({ variant }: { variant: BathroomVariantWithStock }) {
	const { inStock, inUse, dirty } = variant.stock;
	if (inStock + inUse + dirty === 0) return null;
	// Dirtying pulls from clean + in-use; washing pulls from dirty.
	return (
		<div className="grid grid-cols-2 gap-2">
			<BulkMark variantId={variant.id} to="Dirty" label="Mark dirty" icon={<Droplets />} max={inStock + inUse} />
			<BulkMark variantId={variant.id} to="InStock" label="Wash" icon={<WashingMachine />} max={dirty} primary />
		</div>
	);
}

/** A count and an action joined into one control: "[2] Wash". */
function BulkMark({
	variantId,
	to,
	label,
	icon,
	max,
	primary,
}: {
	variantId: string;
	to: "Dirty" | "InStock";
	label: string;
	icon: ReactNode;
	max: number;
	primary?: boolean;
}) {
	const bulkMark = useBulkMarkBathroomUnits();
	const [n, setN] = useState(1);
	const cap = Math.max(1, max);
	const value = Math.min(Math.max(1, n), cap);

	return (
		<div className="recessed flex h-8 items-center rounded-(--control-radius) p-0.5">
			<input
				type="number"
				min={1}
				max={cap}
				value={value}
				disabled={max === 0}
				onChange={(event) => setN(Math.max(1, Math.trunc(+event.target.value) || 1))}
				className="text-label h-7 w-9 min-w-0 rounded-[7px] bg-transparent text-center tabular-nums outline-none focus-visible:bg-white disabled:opacity-45 [&::-webkit-inner-spin-button]:appearance-none"
				aria-label={`How many to ${label.toLowerCase()}`}
			/>
			<Button
				size="sm"
				variant={primary && max > 0 ? "default" : "outline"}
				className="h-7 flex-1"
				disabled={max === 0}
				loading={bulkMark.isPending}
				onClick={() => bulkMark.mutate({ variantId, input: { to, count: Math.min(value, max) } })}
			>
				{!bulkMark.isPending && icon} {label}
			</Button>
		</div>
	);
}
