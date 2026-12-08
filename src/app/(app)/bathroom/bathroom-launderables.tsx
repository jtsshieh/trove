"use client";

import { Droplets, WashingMachine } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyList } from "@/components/empty-list";

import type { BathroomProductWithVariants, BathroomUnitWithProduct, BathroomVariantWithStock } from "./_data/api";
import { useBulkMarkBathroomUnits } from "./_data/mutations";
import { ProductStockCard, StockSummary, unitsByVariant } from "./bathroom-stock-shared";

interface BathroomLaunderablesProps {
	products: BathroomProductWithVariants[];
	units: BathroomUnitWithProduct[];
}

/**
 * Launderable stock board. Per variant: a clean / in-use / dirty summary, a "+ Buy"
 * to add units, and BULK laundry controls — mark several units dirty or wash several
 * clean at once (towels are fungible, so the cycle is count-based, not per-unit).
 */
export function BathroomLaunderables({ products, units }: BathroomLaunderablesProps) {
	if (products.length === 0)
		return <EmptyList main="No launderables yet" sub="Add a launderable in the Catalog tab, then buy units to run them through the wash." />;

	const byVariant = unitsByVariant(units);

	return (
		<div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
			{products.map((product) => (
				<ProductStockCard
					key={product.id}
					product={product}
					byVariant={byVariant}
					summary={(variant) => (
						<StockSummary
							parts={[
								{ label: "clean", value: variant.stock.inStock },
								{ label: "in use", value: variant.stock.inUse },
								{ label: "dirty", value: variant.stock.dirty },
							]}
						/>
					)}
					variantFooter={(variant) => <LaunderableBulkControls variant={variant} />}
				/>
			))}
		</div>
	);
}

function LaunderableBulkControls({ variant }: { variant: BathroomVariantWithStock }) {
	const { inStock, inUse, dirty } = variant.stock;
	// Dirtying pulls from clean + in-use; washing pulls from dirty.
	const dirtyable = inStock + inUse;

	return (
		<div className="bg-muted/30 flex flex-wrap items-center gap-2 border-t px-3 py-2">
			<BulkMarkControl variantId={variant.id} to="Dirty" label="Mark dirty" icon={<Droplets className="size-3.5" />} max={dirtyable} />
			<BulkMarkControl variantId={variant.id} to="InStock" label="Wash" icon={<WashingMachine className="size-3.5" />} max={dirty} />
		</div>
	);
}

function BulkMarkControl({ variantId, to, label, icon, max }: { variantId: string; to: "Dirty" | "InStock"; label: string; icon: ReactNode; max: number }) {
	const bulkMark = useBulkMarkBathroomUnits();
	const [n, setN] = useState(1);
	const cap = Math.max(1, max);
	const value = Math.min(Math.max(1, n), cap);

	return (
		<div className="flex items-center gap-1">
			<Input
				type="number"
				min={1}
				max={cap}
				value={value}
				disabled={max === 0}
				onChange={(event) => setN(Math.max(1, Math.trunc(+event.target.value) || 1))}
				className="h-8 w-14"
				aria-label={`How many to ${label.toLowerCase()}`}
			/>
			<Button
				size="sm"
				variant="secondary"
				disabled={max === 0}
				loading={bulkMark.isPending}
				onClick={() =>
					bulkMark.mutate({
						variantId,
						input: { to, count: Math.min(value, max) },
					})
				}
			>
				{icon} {label}
			</Button>
		</div>
	);
}
