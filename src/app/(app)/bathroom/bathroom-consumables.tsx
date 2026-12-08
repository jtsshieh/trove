"use client";

import { Minus, PackagePlus, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Glider, useGlide } from "@/components/glider";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants, BathroomVariantWithStock } from "./_data/api";
import { useAddBathroomBatch, useUseOneBathroomVariant } from "./_data/mutations";
import { ProductGlyph, RollingCount, ShelfEmpty, StepperTrack, StockLevelTag, levelText, stockLevel, variantName } from "./_components/stock-ui";
import { CreateBathroomProductDialog } from "./bathroom-product-dialogs";
import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { primaryImageKey } from "@/lib/item-images";

interface BathroomConsumablesProps {
	products: BathroomProductWithVariants[];
}

/**
 * How much of each consumable you have. Every variant carries its count on a
 * −/+ stepper (use one, buy one), a colored stock level, and a quick batch buy.
 */
export function BathroomConsumables({ products }: BathroomConsumablesProps) {
	if (products.length === 0)
		return <ShelfEmpty nature="Consumable" title="No consumables yet" action={<CreateBathroomProductDialog nature="Consumable" label="Add consumable" />} />;

	const variants = products.flatMap((p) => p.variants);
	const out = variants.filter((v) => v.stock.onHand === 0).length;
	const low = variants.filter((v) => v.stock.onHand === 1).length;

	return (
		<>
			{(out > 0 || low > 0) && <HeaderMeta>{[out && `${out} out of stock`, low && `${low} running low`].filter(Boolean).join(" · ")}</HeaderMeta>}
			<div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
				{products.map((product, i) => (
					<ConsumableCard key={product.id} product={product} index={i} />
				))}
			</div>
		</>
	);
}

function ConsumableCard({ product, index }: { product: BathroomProductWithVariants; index: number }) {
	return (
		<section className="card-surface animate-rise overflow-hidden rounded-[16px]" style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}>
			<header className="flex items-center gap-3 px-3.5 pt-3.5 pb-2.5">
				<ProductGlyph nature="Consumable" imageKey={primaryImageKey(product)} name={generateBathroomName(product)} className="size-10 rounded-[11px]" />
				<div className="min-w-0">
					<h2 className="text-heading truncate">{generateBathroomName(product)}</h2>
					<p className="text-meta text-muted-foreground truncate">{[product.brandName, product.typeName].filter(Boolean).join(" · ") || "Consumable"}</p>
				</div>
			</header>
			<ul className="flex flex-col px-1.5 pb-1.5">
				{product.variants.map((variant) => (
					<ConsumableVariantRow key={variant.id} product={product} variant={variant} />
				))}
			</ul>
		</section>
	);
}

function ConsumableVariantRow({ product, variant }: { product: BathroomProductWithVariants; variant: BathroomVariantWithStock }) {
	const useOne = useUseOneBathroomVariant();
	const buyOne = useAddBathroomBatch();

	const onHand = variant.stock.onHand;
	const level = stockLevel(onHand);
	const { label, volume } = variantName(variant);
	const busy = useOne.isPending || buyOne.isPending;

	return (
		<li
			className={cn(
				"flex items-center justify-between gap-2 rounded-[11px] px-2 py-2 transition-colors duration-(--dur-fast)",
				level === "out" && "bg-destructive/[0.045]",
				level === "low" && "bg-[oklch(0.97_0.035_75)]",
			)}
		>
			<div className="min-w-0">
				<p className="text-body truncate">
					{label}
					{volume && <span className="text-muted-foreground ml-1">· {volume}</span>}
				</p>
				<StockLevelTag level={level} />
			</div>
			<div className="flex shrink-0 items-center gap-1.5">
				<StepperTrack>
					<Button
						size="icon-sm"
						variant="ghost"
						className="h-7 w-7"
						disabled={busy || onHand === 0}
						loading={useOne.isPending}
						onClick={() => useOne.mutate(variant.id)}
						aria-label={`Use one ${variant.label || "Standard"}`}
					>
						{!useOne.isPending && <Minus />}
					</Button>
					<RollingCount value={onHand} label={`${onHand} on hand`} className={cn("text-heading min-w-7", levelText(level))} />
					<Button
						size="icon-sm"
						variant="ghost"
						className="h-7 w-7"
						disabled={busy}
						loading={buyOne.isPending}
						onClick={() => buyOne.mutate({ variantId: variant.id, input: { quantity: 1 } })}
						aria-label={`Buy one ${variant.label || "Standard"}`}
					>
						{!buyOne.isPending && <Plus />}
					</Button>
				</StepperTrack>
				<BuyBatch product={product} variant={variant} />
			</div>
		</li>
	);
}

const QUICK = [2, 3, 6, 12];
const pickActive = (c: HTMLElement) => c.querySelector("[data-active]");

/** Several at once: a few common amounts one tap away, or type your own. */
function BuyBatch({ product, variant }: { product: BathroomProductWithVariants; variant: BathroomVariantWithStock }) {
	const [open, setOpen] = useState(false);
	const [quantity, setQuantity] = useState(2);
	const buyBatch = useAddBathroomBatch();
	const [chips, setChips] = useState<HTMLElement | null>(null);
	const pill = useGlide(chips, pickActive);

	const name = [generateBathroomName(product), variant.label].filter(Boolean).join(" · ");

	const submit = async (event?: FormEvent<HTMLFormElement>) => {
		event?.preventDefault();
		try {
			await buyBatch.mutateAsync({ variantId: variant.id, input: { quantity } });
			setOpen(false);
			setQuantity(2);
		} catch {
			// onError toast already shown; keep it open for a retry.
		}
	};

	return (
		<Popover
			open={open}
			onOpenChange={(next) => {
				if (!next) setQuantity(2);
				setOpen(next);
			}}
		>
			<PopoverTrigger render={<Button size="sm" variant="outline" className="h-8" aria-label="Buy batch" />}>
				<PackagePlus />
				<span className="hidden sm:inline">Batch</span>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-64 gap-3 p-3">
				<form onSubmit={submit} className="flex flex-col gap-3">
					<div>
						<PopoverTitle className="text-heading">Buy a batch</PopoverTitle>
						<p className="text-meta text-muted-foreground truncate">{name}</p>
					</div>
					<div ref={setChips} className="relative flex items-center gap-1.5">
						<Glider state={pill} className="pill rounded-[8px]" />
						{QUICK.map((n) => (
							<button
								key={n}
								type="button"
								aria-pressed={quantity === n}
								data-active={quantity === n || undefined}
								onClick={() => setQuantity(n)}
								className={cn(
									"text-label relative h-8 flex-1 rounded-[8px] tabular-nums",
									quantity === n ? "text-brand-ink" : "text-muted-foreground hover:text-foreground",
								)}
							>
								{n}
							</button>
						))}
						<Input
							type="number"
							min={1}
							value={quantity}
							onChange={(event) => setQuantity(Math.max(1, Math.trunc(+event.target.value) || 1))}
							className="h-8 w-14 text-center"
							aria-label="Quantity"
						/>
					</div>
					<Button type="submit" loading={buyBatch.isPending}>
						Add {quantity} to stock
					</Button>
				</form>
			</PopoverContent>
		</Popover>
	);
}
