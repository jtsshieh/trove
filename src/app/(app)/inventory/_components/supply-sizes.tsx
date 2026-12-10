"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Trash } from "lucide-react";
import { useState } from "react";

import { NumberField } from "@/components/number-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import { useAddItemVariant, useDeleteUnusedVariant, useEditBathroomVariant } from "@/app/(app)/bathroom/_data/mutations";
import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";

import { supplyTitle } from "../board-model";
import { StockLink } from "./stock-link";

/**
 * A supply's sizes in its own app's edit dialog (a screen protector, an air
 * filter, a duvet cover): each named and counted per pack, like Bathroom's
 * catalog sizes. Its stock is Inventory's, which this links to.
 */
export function SupplySizes({ itemId, disabled = false }: { itemId: string; disabled?: boolean }) {
	const { data } = useQuery(suppliesQueryOptions);
	const addVariant = useAddItemVariant();
	const product = data?.find((p) => p.itemId === itemId);
	if (!product || product.nature === "Durable") return null;
	const name = supplyTitle(product);

	return (
		<section aria-labelledby="supply-sizes" className="flex flex-col gap-2" data-testid="supply-sizes">
			<div className="flex items-center gap-2">
				<h3 id="supply-sizes" className="text-label font-medium">
					Sizes
				</h3>
				<StockLink product={product} className="ml-auto" />
			</div>
			<div className="flex flex-col gap-2">
				{product.variants.map((variant) => (
					<SizeRow key={variant.id} variant={variant} name={name} only={product.variants.length === 1} disabled={disabled} />
				))}
			</div>
			<div>
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={disabled}
					loading={addVariant.isPending}
					onClick={() => addVariant.mutate({ itemId, input: {} })}
				>
					<Plus /> Add another size
				</Button>
			</div>
		</section>
	);
}

/** One size: its name and pack count, saved as they're left. One never bought can be deleted. */
function SizeRow({
	variant,
	name,
	only,
	disabled,
}: {
	variant: BathroomVariantWithStock;
	name: string;
	/** The only size: it can't be deleted, and needs no name. */
	only: boolean;
	disabled: boolean;
}) {
	const edit = useEditBathroomVariant();
	const remove = useDeleteUnusedVariant();
	const [label, setLabel] = useState(variant.label ?? "");
	const sizeName = [name, variant.label?.trim()].filter(Boolean).join(" · ");

	return (
		<div data-testid="supply-size" className="flex flex-wrap items-end gap-2 rounded-[12px] bg-black/[0.025] p-2 shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.06)]">
			<div className="flex min-w-32 flex-1 flex-col gap-1">
				<Label className="text-meta text-muted-foreground">Size</Label>
				<Input
					disabled={disabled}
					placeholder={only ? "Standard" : "e.g. 2-pack"}
					aria-label="Size name"
					value={label}
					onChange={(event) => setLabel(event.target.value)}
					onBlur={() => {
						const next = label.trim() || null;
						if (next !== (variant.label ?? null)) edit.mutate({ id: variant.id, input: { label: next } });
					}}
				/>
			</div>
			<NumberField
				label="Pack of"
				integer
				value={variant.count}
				disabled={disabled}
				onCommit={(count) => count !== variant.count && edit.mutate({ id: variant.id, input: { count } })}
			/>
			{!only && (
				<div className="flex h-8 items-center">
					<Button
						type="button"
						size="icon-sm"
						variant="ghost"
						aria-label={`Delete ${sizeName}`}
						title={variant.stock.onHand > 0 ? "It has stock, so it stays" : "Delete this size"}
						disabled={disabled || remove.isPending || variant.stock.onHand > 0}
						onClick={() => remove.mutate(variant.id)}
					>
						<Trash />
					</Button>
				</div>
			)}
		</div>
	);
}
