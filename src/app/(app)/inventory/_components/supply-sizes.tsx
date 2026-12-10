"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Plus, Trash } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import { NumberField } from "@/components/number-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UNPLACED } from "@/lib/domains/supplies/schemas";
import { LINKED_ITEM_PARAM } from "@/lib/use-linked-item";

import type { BathroomVariantWithStock, SupplyProduct } from "@/app/(app)/bathroom/_data/api";
import { useAddItemVariant, useDeleteUnusedVariant, useEditBathroomVariant } from "@/app/(app)/bathroom/_data/mutations";
import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";

import { supplyTitle } from "../board-model";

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
	const stock = stockLink(product);

	return (
		<section aria-labelledby="supply-sizes" className="flex flex-col gap-2" data-testid="supply-sizes">
			<div className="flex items-center gap-2">
				<h3 id="supply-sizes" className="text-label font-medium">
					Sizes
				</h3>
				<Link href={stock.href} className="text-meta text-brand-ink ml-auto inline-flex items-center gap-0.5 font-medium hover:underline">
					{stock.label}
					<ArrowUpRight className="size-3" />
				</Link>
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

/**
 * Where a supply's stock is managed: towels and linens on Laundry; a used-up one
 * on the Board, ringed at the first place it's kept (as Find links it), else Stock.
 */
function stockLink(product: SupplyProduct): { href: Route; label: string } {
	if (product.nature === "Launderable") return { href: "/inventory/laundry", label: "Inventory › Laundry" };
	const place = product.variants.flatMap((v) => Object.entries(v.stock.byPlace)).find(([id, s]) => id !== UNPLACED && s.open + s.inStock > 0)?.[0];
	if (!place) return { href: "/inventory/stock", label: "Inventory › Stock" };
	return { href: `/inventory?${new URLSearchParams({ place, [LINKED_ITEM_PARAM]: product.id })}` as Route, label: "Inventory › Board" };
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
