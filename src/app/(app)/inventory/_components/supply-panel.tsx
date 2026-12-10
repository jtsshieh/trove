"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CircleCheck, PackagePlus, Play, Plus, Trash } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { NumberField } from "@/components/number-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UNPLACED } from "@/lib/domains/supplies/schemas";
import { cn } from "@/lib/utils";

import type { BathroomVariantWithStock, SupplyProduct } from "@/app/(app)/bathroom/_data/api";
import {
	useAddItemVariant,
	useDeleteUnusedVariant,
	useEditBathroomVariant,
	useFinishBathroomUnit,
	useOpenBathroomUnit,
} from "@/app/(app)/bathroom/_data/mutations";
import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { NATURE } from "@/app/(app)/bathroom/_components/stock-ui";

import { supplyTitle } from "../board-model";
import { BuyUnits } from "./buy-units";
import { usePlaceCounts, type PlaceCount } from "./unit-places";

/**
 * A supply's stock in its own app's edit dialog (a screen protector, an air
 * filter, a duvet cover): each size, named and counted per pack, with where its
 * units are ("Home 1 in use · 2 spare"), Use one and Buy. Bathroom's own
 * products keep theirs on the board and Stock.
 */
export function SupplyPanel({ itemId, disabled = false }: { itemId: string; disabled?: boolean }) {
	const { data } = useQuery(suppliesQueryOptions);
	const addVariant = useAddItemVariant();
	const product = data?.find((p) => p.itemId === itemId);
	if (!product || product.nature === "Durable") return null;
	const { state } = NATURE[product.nature];
	const name = supplyTitle(product);

	return (
		<section aria-labelledby="supply-stock" className="flex flex-col gap-2" data-testid="supply-stock">
			<div className="flex items-center gap-2">
				<h3 id="supply-stock" className="text-label font-medium">
					Stock
				</h3>
				<Link
					href={product.nature === "Launderable" ? state.href : "/inventory/stock"}
					className="text-meta text-brand-ink ml-auto inline-flex items-center gap-0.5 font-medium hover:underline"
				>
					{product.nature === "Launderable" ? "Laundry" : "Inventory › Stock"}
					<ArrowUpRight className="size-3" />
				</Link>
			</div>
			<div className="flex flex-col gap-2">
				{product.variants.map((variant) => (
					<SizeRow key={variant.id} product={product} variant={variant} name={name} only={product.variants.length === 1} disabled={disabled} />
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

/** One size: its name and pack count (saved as they're left), where its units are, and its steps. */
function SizeRow({
	product,
	variant,
	name,
	only,
	disabled,
}: {
	product: SupplyProduct;
	variant: BathroomVariantWithStock;
	name: string;
	/** The only size: it can't be deleted, and needs no name. */
	only: boolean;
	disabled: boolean;
}) {
	const edit = useEditBathroomVariant();
	const remove = useDeleteUnusedVariant();
	const [label, setLabel] = useState(variant.label ?? "");
	const counts = usePlaceCounts(variant);
	const consumable = product.nature === "Consumable";
	const sizeName = [name, variant.label?.trim()].filter(Boolean).join(" · ");

	return (
		<div data-testid="supply-size" className="flex flex-col gap-1.5 rounded-[12px] bg-black/[0.025] p-2 shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.06)]">
			<div className="flex flex-wrap items-end gap-2">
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
				<div className="ml-auto flex h-8 items-center gap-1">
					{consumable && !variant.isRefill && <UseOne variant={variant} name={sizeName} counts={counts} disabled={disabled} />}
					{/* Buy's form sits in a popover, but its submit still bubbles to the dialog's form. */}
					<span className="contents" onSubmit={(event) => event.stopPropagation()}>
						<BuyUnits
							variant={variant}
							name={sizeName}
							trigger={<Button type="button" size="sm" variant="outline" disabled={disabled} aria-label={`Buy ${sizeName}`} />}
						>
							<PackagePlus /> Buy
						</BuyUnits>
					</span>
					{!only && (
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
					)}
				</div>
			</div>
			<PlaceLine counts={counts} launderable={product.nature === "Launderable"} />
		</div>
	);
}

/** "Home 1 in use · 2 spare, Dorm 1 spare", or None left. */
function PlaceLine({ counts, launderable }: { counts: PlaceCount[]; launderable: boolean }) {
	if (counts.length === 0) return <p className="text-meta text-destructive px-0.5 font-medium">None left</p>;
	return (
		<p className="text-meta text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 px-0.5 tabular-nums" data-testid="size-places">
			{counts.map(({ key, name, stock }) => {
				const dirty = stock.onHand - stock.inStock - stock.open - stock.inUse;
				const parts = launderable
					? [stock.inStock > 0 && `${stock.inStock} clean`, stock.inUse > 0 && `${stock.inUse} in use`, dirty > 0 && `${dirty} to wash`]
					: [stock.open > 0 && `${stock.open} in use`, stock.inStock > 0 && `${stock.inStock} spare`, stock.inUse > 0 && `${stock.inUse} on a trip`];
				return (
					<span key={key}>
						<span className={cn("text-foreground font-medium", key === UNPLACED && "italic")}>{name}</span> {parts.filter(Boolean).join(" · ")}
					</span>
				);
			})}
		</p>
	);
}

/**
 * Use one: the one in use is finished and the next spare there goes into use;
 * with none in use, a spare goes into use where it's kept.
 */
function UseOne({ variant, name, counts, disabled }: { variant: BathroomVariantWithStock; name: string; counts: PlaceCount[]; disabled: boolean }) {
	const finish = useFinishBathroomUnit();
	const start = useOpenBathroomUnit();
	const openAt = counts.find((c) => c.stock.open > 0);
	const storedAt = counts.find((c) => c.stock.inStock > 0);
	const at = (c: PlaceCount) => (c.key === UNPLACED ? null : c.key);
	const pending = finish.isPending || start.isPending;

	function run() {
		if (openAt)
			finish.mutate(
				{ variantId: variant.id, input: { placeId: at(openAt) } },
				{
					onSuccess: ({ openedNext, sealedLeft }) =>
						toast.success(openedNext ? `Used one · the next ${name} is in use` : `Used up the last ${name} at ${openAt.name}`, {
							description: `${sealedLeft} spare left at ${openAt.name}`,
						}),
				},
			);
		else if (storedAt)
			start.mutate(
				{ variantId: variant.id, input: { placeId: at(storedAt) } },
				{ onSuccess: ({ sealedLeft }) => toast.success(`Started a ${name} at ${storedAt.name}`, { description: `${sealedLeft} spare left` }) },
			);
	}

	return (
		<Button
			type="button"
			size="sm"
			variant="outline"
			loading={pending}
			disabled={disabled || pending || (!openAt && !storedAt)}
			title={openAt ? `Finish the one in use at ${openAt.name}; the next goes into use` : "Put a spare into use"}
			onClick={run}
		>
			{!pending && (openAt ? <CircleCheck /> : <Play />)}
			Use one
		</Button>
	);
}
