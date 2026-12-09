"use client";

import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppChip } from "@/components/app-chip";
import { PriceInput } from "@/components/price-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { useVolumeUnit } from "@/components/volume-unit";
import { getApp } from "@/lib/apps";
import { orderHref, orderKey } from "@/lib/orders";

import type { OrderableItem } from "../_data/api";
import { useAddOrderLine } from "../_data/mutations";
import { orderableItemsQueryOptions } from "../_data/queries";
import { ItemPicker, itemKey } from "./item-picker";
import { lineTile } from "./lines";
import { Thumb } from "./marks";
import { fromDayValue } from "./order-dialog";

/**
 * A new order, started with its first item: where it was bought, its number and
 * day, and that item's count and price. More items join from the order itself.
 * `initialItem` ("closet:abc") comes from an item's own "Add an order".
 */
export function NewOrderDialog({
	open,
	onOpenChange,
	retailers,
	initialItem,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Retailers already used, suggested as you type. */
	retailers: string[];
	initialItem?: string | null;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[88vh] overflow-x-hidden overflow-y-auto sm:max-w-lg" data-testid="new-order-dialog">
				{open && <NewOrderForm retailers={retailers} initialItem={initialItem ?? null} onDone={() => onOpenChange(false)} />}
			</DialogContent>
		</Dialog>
	);
}

function NewOrderForm({ retailers, initialItem, onDone }: { retailers: string[]; initialItem: string | null; onDone: () => void }) {
	const router = useRouter();
	const unit = useVolumeUnit();
	const add = useAddOrderLine();
	const { data: items } = useQuery(orderableItemsQueryOptions);
	const [picked, setPicked] = useState<OrderableItem | null>(null);
	const item = picked ?? (initialItem ? (items?.find((i) => itemKey(i) === initialItem) ?? null) : null);
	const [retailer, setRetailer] = useState("");
	const [orderNumber, setOrderNumber] = useState("");
	const [day, setDay] = useState("");
	const [quantity, setQuantity] = useState(1);
	const [packSize, setPackSize] = useState(1);
	const [unitPriceCents, setUnitPrice] = useState<number | null>(null);
	const [listPriceCents, setListPrice] = useState<number | null>(null);
	const [choosing, setChoosing] = useState(false);
	const pack = packSize > 1;

	async function submit(event: FormEvent) {
		event.preventDefault();
		if (!item || !retailer.trim()) return;
		const header = { retailer: retailer.trim(), orderNumber: orderNumber.trim() || null, orderedAt: fromDayValue(day) };
		try {
			const line = await add.mutateAsync({
				app: item.app,
				itemId: item.item.id,
				...header,
				quantity,
				unitPriceCents,
				listPriceCents,
				...(item.app === "closet" && { packSize }),
			});
			toast.success(`Added an order from ${header.retailer}`);
			onDone();
			router.replace(orderHref(orderKey(header) ?? `line~${item.app}~${line.id}`), { scroll: false });
		} catch {
			// The mutation already showed a toast.
		}
	}

	const tile = item ? lineTile(item, unit) : null;
	return (
		<form onSubmit={submit} className="flex min-w-0 flex-col gap-4">
			<DialogHeader>
				<DialogTitle>New order</DialogTitle>
				<DialogDescription>Start it with one item; add the rest from the order.</DialogDescription>
			</DialogHeader>

			<div className="grid grid-cols-2 gap-2">
				<div className="col-span-2 flex flex-col gap-1">
					<Label htmlFor="new-order-retailer" className="text-meta text-muted-foreground">
						Retailer
					</Label>
					<Input id="new-order-retailer" list="known-retailers" value={retailer} onChange={(e) => setRetailer(e.target.value)} autoFocus />
					<datalist id="known-retailers">
						{retailers.map((r) => (
							<option key={r} value={r} />
						))}
					</datalist>
				</div>
				<div className="flex min-w-0 flex-col gap-1">
					<Label htmlFor="new-order-number" className="text-meta text-muted-foreground">
						Order #
					</Label>
					<Input id="new-order-number" className="font-mono" spellCheck={false} value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
				</div>
				<div className="flex min-w-0 flex-col gap-1">
					<Label htmlFor="new-order-date" className="text-meta text-muted-foreground">
						Date
					</Label>
					<Input id="new-order-date" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
				</div>
			</div>

			<div className="flex flex-col gap-1.5">
				<span className="text-meta text-muted-foreground">Item</span>
				{item && tile && !choosing ? (
					<div className="bg-muted/40 flex min-w-0 items-center gap-2.5 rounded-lg p-2">
						<Thumb content={tile} className="size-10 rounded-lg" />
						<span className="flex min-w-0 flex-1 flex-col">
							<span className="text-label truncate font-medium">{tile.label ?? tile.title}</span>
							<span className="text-meta text-muted-foreground flex items-center gap-1">
								<AppChip app={getApp(item.app)!} className="size-4 rounded-[5px]" />
								{getApp(item.app)!.name}
							</span>
						</span>
						<Button type="button" size="icon-sm" variant="ghost" aria-label="Choose another item" onClick={() => setChoosing(true)}>
							<X />
						</Button>
					</div>
				) : (
					<ItemPicker
						onPick={(i) => {
							setPicked(i);
							setChoosing(false);
						}}
						onCancel={item ? () => setChoosing(false) : undefined}
					/>
				)}
			</div>

			{item && !choosing && (
				<div className="flex flex-wrap items-center gap-2">
					<InputGroup className="w-24">
						<InputGroupAddon>
							<InputGroupText>Qty</InputGroupText>
						</InputGroupAddon>
						<InputGroupInput
							aria-label="Quantity"
							type="number"
							inputMode="numeric"
							min={1}
							value={quantity}
							onChange={(e) => setQuantity(Math.max(1, Math.round(Number(e.target.value) || 1)))}
						/>
					</InputGroup>
					{item.app === "closet" && (
						<InputGroup className="w-32">
							<InputGroupAddon>
								<InputGroupText>Pack of</InputGroupText>
							</InputGroupAddon>
							<InputGroupInput
								aria-label="Pieces per pack"
								type="number"
								inputMode="numeric"
								min={1}
								value={packSize}
								onChange={(e) => setPackSize(Math.max(1, Math.round(Number(e.target.value) || 1)))}
							/>
						</InputGroup>
					)}
					<PriceInput label={pack ? "Price paid per pack" : "Price paid per unit"} cents={unitPriceCents} onChange={setUnitPrice} />
					<span className="text-meta text-muted-foreground">{pack ? "a pack, was" : "each, was"}</span>
					<PriceInput
						label={pack ? "Original price per pack" : "Original price per unit"}
						placeholder="Original"
						cents={listPriceCents}
						onChange={setListPrice}
					/>
				</div>
			)}

			<div className="flex justify-end gap-2">
				<Button type="button" variant="ghost" onClick={onDone}>
					Cancel
				</Button>
				<Button type="submit" loading={add.isPending} disabled={!item || choosing || !retailer.trim()}>
					Add order
				</Button>
			</div>
		</form>
	);
}
