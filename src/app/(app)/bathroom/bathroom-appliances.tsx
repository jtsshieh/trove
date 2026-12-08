"use client";

import { ArrowDownToLine, ArrowUpFromLine, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants, BathroomUnitWithProduct } from "./_data/api";
import { useCheckInBathroomUnit, useCheckOutBathroomUnit, useEndBathroomUnit } from "./_data/mutations";
import { ShelfEmpty, variantName } from "./_components/stock-ui";
import { CreateBathroomProductDialog } from "./bathroom-product-dialogs";
import { ProductStockCard, unitsByVariant } from "./bathroom-stock-shared";

interface BathroomAppliancesProps {
	products: BathroomProductWithVariants[];
	units: BathroomUnitWithProduct[];
}

/**
 * Appliance stock. Per appliance: how many you own, split in stock / in use, a −/+
 * to drop or buy one, and each unit's lifecycle (check out → check in or retire).
 */
export function BathroomAppliances({ products, units }: BathroomAppliancesProps) {
	if (products.length === 0)
		return <ShelfEmpty nature="Appliance" title="No appliances yet" action={<CreateBathroomProductDialog nature="Appliance" label="Add appliance" />} />;

	const byVariant = unitsByVariant(units);

	return (
		<div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
			{products.map((product, i) => (
				<ProductStockCard
					key={product.id}
					index={i}
					nature="Appliance"
					product={product}
					byVariant={byVariant}
					parts={(variant) => [
						{ label: "in stock", value: variant.stock.inStock, tone: "bg-brand" },
						{ label: "in use", value: variant.stock.inUse, tone: "bg-[oklch(0.72_0.15_70)]" },
					]}
					renderUnit={(unit) => <ApplianceUnitRow key={unit.id} unit={unit} />}
				/>
			))}
		</div>
	);
}

function ApplianceUnitRow({ unit }: { unit: BathroomUnitWithProduct }) {
	const checkOut = useCheckOutBathroomUnit();
	const checkIn = useCheckInBathroomUnit();
	const end = useEndBathroomUnit();
	const inUse = unit.state === "InUse";
	const { label, volume } = variantName(unit.variant.label, unit.variant.capacityMl);

	return (
		<li className="animate-rise flex items-center justify-between gap-3 rounded-[10px] px-1.5 py-1 transition-colors hover:bg-black/[0.025]">
			<p className="text-meta flex min-w-0 items-center gap-2">
				<span className={cn("size-1.5 shrink-0 rounded-full", inUse ? "bg-[oklch(0.72_0.15_70)]" : "bg-brand")} />
				<span className="truncate">
					<span className="font-medium">{inUse ? "In use" : "In stock"}</span>
					<span className="text-muted-foreground"> · {[label, volume].filter(Boolean).join(" · ")}</span>
				</span>
			</p>
			<div className="flex shrink-0 items-center gap-1">
				{inUse ? (
					<>
						<Button size="sm" variant="outline" loading={checkIn.isPending} onClick={() => checkIn.mutate(unit.id)}>
							<ArrowDownToLine /> Check in
						</Button>
						<Button size="sm" variant="destructive" loading={end.isPending} onClick={() => end.mutate(unit.id)}>
							<Trash2 /> Retire
						</Button>
					</>
				) : (
					<Button size="sm" variant="outline" loading={checkOut.isPending} onClick={() => checkOut.mutate({ id: unit.id })}>
						<ArrowUpFromLine /> Check out
					</Button>
				)}
			</div>
		</li>
	);
}
