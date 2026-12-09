"use client";

import { type ReactElement, type ReactNode, useState, type FormEvent } from "react";

import { Glider, useGlide } from "@/components/glider";
import { PlaceSelect } from "@/components/places/place-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { usePlacePaths } from "@/lib/places";
import { cn } from "@/lib/utils";

import type { BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import { useAddBathroomBatch } from "@/app/(app)/bathroom/_data/mutations";
import { UNPLACED } from "@/app/(app)/bathroom/_data/schemas";

const QUICK = [1, 2, 3, 6, 12];
const LAST_PLACE = "trove:bathroom-buy-place";
const pickActive = (c: HTMLElement) => c.querySelector("[data-active]");

/**
 * Buying some of a variant: how many, and where they go. The place starts at
 * `placeId` when given (the board's place), else the one last bought into, else
 * where this variant already is when that's one place, else it waits to be
 * picked, so nothing lands at Home unasked.
 */
export function BuyForm({
	variant,
	name,
	placeId: givenPlaceId,
	title,
	onDone,
}: {
	variant: BathroomVariantWithStock;
	name: string;
	placeId?: string;
	/** The surface's own title element (a popover's or a dialog's), so it labels it. */
	title: ReactNode;
	onDone: () => void;
}) {
	const places = usePlacePaths();
	const [quantity, setQuantity] = useState(1);
	const [placeId, setPlaceId] = useState<string | null>(() => {
		if (givenPlaceId) return givenPlaceId;
		const known = new Set(places?.map((p) => p.id));
		const last = localStorage.getItem(LAST_PLACE);
		const here = Object.keys(variant.stock.byPlace).filter((id) => id !== UNPLACED);
		return last && known.has(last) ? last : here.length === 1 ? here[0] : null;
	});
	const buy = useAddBathroomBatch();
	const [chips, setChips] = useState<HTMLElement | null>(null);
	const pill = useGlide(chips, pickActive);

	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!placeId) return;
		try {
			await buy.mutateAsync({ variantId: variant.id, input: { quantity, placeId } });
			localStorage.setItem(LAST_PLACE, placeId);
			onDone();
		} catch {
			// onError toast already shown; keep it open for a retry.
		}
	};

	return (
		<form onSubmit={submit} className="flex flex-col gap-3">
			<div>
				{title}
				<p className="text-meta text-muted-foreground truncate">{name}</p>
			</div>
			<div ref={setChips} className="relative flex items-center gap-1">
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
			<div className="flex flex-col gap-1">
				<Label className="text-meta text-muted-foreground">Where they go</Label>
				<PlaceSelect value={placeId} onChange={setPlaceId} disabled={buy.isPending} />
			</div>
			<Button type="submit" loading={buy.isPending} disabled={!placeId}>
				Add {quantity} to stock
			</Button>
		</form>
	);
}

/** Buy behind a button, as a popover. */
export function BuyUnits({
	variant,
	name,
	placeId,
	trigger,
	children,
}: {
	variant: BathroomVariantWithStock;
	name: string;
	/** Where they go, when the list is already about one place. */
	placeId?: string;
	/** The button that opens it, holding `children`. */
	trigger: ReactElement;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger render={trigger}>{children}</PopoverTrigger>
			<PopoverContent align="end" className="w-72 gap-3 p-3">
				{/* Mounted per open, so each starts fresh at one. */}
				{open && (
					<BuyForm
						variant={variant}
						name={name}
						placeId={placeId}
						title={<PopoverTitle className="text-heading">Buy</PopoverTitle>}
						onDone={() => setOpen(false)}
					/>
				)}
			</PopoverContent>
		</Popover>
	);
}
