"use client";

import { format } from "date-fns";
import { ChevronRight } from "lucide-react";
import { type ReactElement, type ReactNode, useState, type FormEvent } from "react";

import { Glider, useGlide } from "@/components/glider";
import { PlaceSelect } from "@/components/places/place-fields";
import { PriceInput } from "@/components/price-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { usePlacePaths } from "@/lib/places";
import { cn } from "@/lib/utils";

import type { BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import { useAddBathroomBatch } from "@/app/(app)/bathroom/_data/mutations";
import { UNPLACED } from "@/lib/domains/supplies/schemas";

const QUICK = [1, 2, 3, 6, 12];
const LAST_PLACE = "trove:bathroom-buy-place";
const pickActive = (c: HTMLElement) => c.querySelector("[data-active]");

/** A place a bought one can go straight to: the home it's used at. */
type Spot = { id: string; name: string };

/**
 * Buying some of a supply: which size (when it comes in more than one, the
 * refill pouch included), how many, and where they go. The place starts at
 * `placeId` when given (the home's stock, or the board's place), else the one
 * last bought into, else where this size already is when that's one place, else
 * it waits to be picked, so nothing lands at Home unasked. With nothing in use at
 * its home (`startAt`), the first can go straight into use there; a refill can
 * go straight onto the bottle in use there (`refillAt`).
 */
export function BuyForm({
	variant: given,
	sizes = [given],
	sizeName = (v) => v.label ?? "Standard",
	name,
	placeId: givenPlaceId,
	startAt,
	refillAt,
	title,
	onDone,
}: {
	variant: BathroomVariantWithStock;
	/** The sizes to choose from; with more than one, choosing comes first. */
	sizes?: BathroomVariantWithStock[];
	sizeName?: (variant: BathroomVariantWithStock) => string;
	name: string;
	placeId?: string;
	startAt?: Spot | null;
	refillAt?: Spot | null;
	/** The surface's own title element (a popover's or a dialog's), so it labels it. */
	title: ReactNode;
	onDone: () => void;
}) {
	const [variant, setVariant] = useState<BathroomVariantWithStock | null>(sizes.length > 1 ? null : given);
	if (!variant)
		return (
			<div className="flex flex-col gap-3" data-testid="buy-size">
				<div>
					{title}
					<p className="text-meta text-muted-foreground truncate">{name} · which one?</p>
				</div>
				<div className="flex flex-col gap-1.5">
					{sizes.map((v) => (
						<button
							key={v.id}
							type="button"
							onClick={() => setVariant(v)}
							className="raised text-label flex min-h-11 items-center justify-between gap-2 rounded-[10px] px-3 text-left outline-none focus-visible:shadow-[var(--focus-ring)]"
						>
							<span className="font-medium">{sizeName(v)}</span>
							<span className="text-meta text-muted-foreground tabular-nums">{v.stock.inStock > 0 ? `${v.stock.inStock} stored` : "none stored"}</span>
						</button>
					))}
				</div>
			</div>
		);
	return (
		<QuantityForm
			variant={variant}
			label={sizes.length > 1 ? sizeName(variant) : null}
			onBack={sizes.length > 1 ? () => setVariant(null) : undefined}
			name={name}
			placeId={givenPlaceId}
			startAt={variant.isRefill ? null : startAt}
			refillAt={variant.isRefill ? refillAt : null}
			title={title}
			onDone={onDone}
		/>
	);
}

function QuantityForm({
	variant,
	label,
	onBack,
	name,
	placeId: givenPlaceId,
	startAt,
	refillAt,
	title,
	onDone,
}: {
	variant: BathroomVariantWithStock;
	label: string | null;
	onBack?: () => void;
	name: string;
	placeId?: string;
	startAt?: Spot | null;
	refillAt?: Spot | null;
	title: ReactNode;
	onDone: () => void;
}) {
	// Starting one is the point when none is in use; refilling is a choice.
	const [now, setNow] = useState(!!startAt);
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
	const [order, setOrder] = useState<OrderDetails>(NO_ORDER);
	const [chips, setChips] = useState<HTMLElement | null>(null);
	const pill = useGlide(chips, pickActive);

	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!placeId) return;
		try {
			await buy.mutateAsync({
				variantId: variant.id,
				input: {
					quantity,
					placeId,
					startAt: now && startAt ? startAt.id : null,
					refillAt: now && refillAt ? refillAt.id : null,
					retailer: order.retailer.trim() || null,
					orderNumber: order.orderNumber.trim() || null,
					acquiredAt: order.date ? new Date(`${order.date}T12:00:00`) : undefined,
					unitPriceCents: order.paid,
					listPriceCents: order.list,
				},
			});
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
				<p className="text-meta text-muted-foreground truncate">
					{onBack && (
						<button type="button" onClick={onBack} className="hover:text-foreground mr-1 rounded-sm" aria-label="Choose another size">
							‹
						</button>
					)}
					{[name, label].filter(Boolean).join(" · ")}
				</p>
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
			{(startAt || refillAt) && (
				<label className="bg-accent/60 text-label flex items-start gap-2.5 rounded-[10px] px-3 py-2">
					<Checkbox checked={now} onCheckedChange={(on) => setNow(on)} className="mt-0.5" />
					<span className="flex flex-col">
						{startAt ? `Start one now at ${startAt.name}` : `Refill the bottle at ${refillAt!.name} now`}
						<span className="text-meta text-muted-foreground">
							{startAt
								? quantity > 1
									? `None in use there. 1 goes in use, ${quantity - 1} to stock.`
									: "None in use there. It goes straight into use."
								: `Uses one of the ${quantity}.`}
						</span>
					</span>
				</label>
			)}
			<OrderFields value={order} onChange={setOrder} disabled={buy.isPending} />
			<Button type="submit" loading={buy.isPending} disabled={!placeId}>
				{now && startAt ? `Add ${quantity}` : `Add ${quantity} to stock`}
			</Button>
		</form>
	);
}

type OrderDetails = { retailer: string; orderNumber: string; date: string; paid: number | null; list: number | null };
const NO_ORDER: OrderDetails = { retailer: "", orderNumber: "", date: "", paid: null, list: null };

/**
 * Where it was bought, folded away until wanted: the store, the order number,
 * the day, and the price paid and before any discount, each per unit. Lines
 * with the same store and order number (or day) group into one order.
 */
function OrderFields({ value, onChange, disabled }: { value: OrderDetails; onChange: (next: OrderDetails) => void; disabled?: boolean }) {
	const [open, setOpen] = useState(false);
	const set = (patch: Partial<OrderDetails>) => onChange({ ...value, ...patch });
	const [today] = useState(() => format(new Date(), "yyyy-MM-dd"));
	const filled = [value.retailer.trim(), value.paid != null && `$${(value.paid / 100).toFixed(2)} each`].filter(Boolean).join(" · ");
	return (
		<div className="flex flex-col gap-2">
			<button
				type="button"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
				className="text-meta text-muted-foreground hover:text-foreground flex min-w-0 items-center gap-1 self-start rounded-sm"
			>
				<ChevronRight className={cn("size-3.5 shrink-0 transition-transform duration-200 ease-(--ease-out)", open && "rotate-90")} />
				Order details
				{!open && filled && <span className="text-foreground/70 truncate">· {filled}</span>}
			</button>
			{open && (
				<fieldset disabled={disabled} className="animate-rise grid grid-cols-2 gap-2">
					<Input aria-label="Store" placeholder="Store" value={value.retailer} onChange={(e) => set({ retailer: e.target.value })} className="col-span-2" />
					<Input aria-label="Order number" placeholder="Order #" value={value.orderNumber} onChange={(e) => set({ orderNumber: e.target.value })} />
					<Input aria-label="Date bought" type="date" max={today} value={value.date || today} onChange={(e) => set({ date: e.target.value })} />
					<PriceInput label="Price paid each" placeholder="Paid each" cents={value.paid} onChange={(paid) => set({ paid })} />
					<PriceInput label="Original price each" placeholder="Was" cents={value.list} onChange={(list) => set({ list })} />
				</fieldset>
			)}
		</div>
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
