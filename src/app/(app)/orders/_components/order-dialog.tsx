"use client";

import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowUpRight, Pencil, Plus, Trash } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppChip } from "@/components/app-chip";
import { percentOff, packLabel } from "@/components/orders-field";
import { PriceInput } from "@/components/price-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { useVolumeUnit } from "@/components/volume-unit";
import { getApp } from "@/lib/apps";
import { orderKey } from "@/lib/orders";

import type { Order, OrderLine } from "../_data/api";
import { useAddOrderLine, useEditOrderHeader, useEditOrderLine, useRemoveOrderLine } from "../_data/mutations";
import { ItemPicker } from "./item-picker";
import { formatAmounts, formatDay, itemHref, lineTile, lineVariant, money, orderTotals } from "./lines";
import { RetailerMark, Thumb } from "./marks";

/**
 * One order, and where it's managed: its retailer, number and date (shared by
 * every line), each line's count and prices, adding an item and taking one off.
 * Each line links to its item in its own app.
 */
export function OrderDialog({
	order,
	onOpenChange,
	onRekey,
}: {
	order: Order | null;
	onOpenChange: (open: boolean) => void;
	/** The order's key changed (a new retailer, number or date): follow it. */
	onRekey: (from: string, to: string) => void;
}) {
	return (
		<Dialog open={!!order} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[88vh] gap-0 overflow-x-hidden overflow-y-auto p-0 sm:max-w-xl" data-testid="order-dialog">
				{order && <OrderBody order={order} onRekey={onRekey} />}
			</DialogContent>
		</Dialog>
	);
}

/** An order's URL key once its header changes, so the dialog follows it. */
const keyAfter = (header: Parameters<typeof orderKey>[0], line: OrderLine) => orderKey(header) ?? `line~${line.app}~${line.id}`;

function OrderBody({ order, onRekey }: { order: Order; onRekey: (from: string, to: string) => void }) {
	const { paid, saved, units, unpriced } = orderTotals(order.lines);
	const [editing, setEditing] = useState(false);
	const [adding, setAdding] = useState(false);
	return (
		<>
			{editing ? (
				<HeaderForm order={order} onRekey={onRekey} onDone={() => setEditing(false)} />
			) : (
				<DialogHeader className="flex-row items-center gap-3 p-4 pr-12">
					<RetailerMark name={order.retailer} logo={order.retailerLogo} className="size-11" />
					<div className="flex min-w-0 flex-1 flex-col gap-0.5">
						<DialogTitle className="text-title truncate">{order.retailer}</DialogTitle>
						<DialogDescription className="text-meta text-muted-foreground flex flex-wrap gap-x-1.5">
							{order.orderNumber ? <span className="font-mono break-all">#{order.orderNumber}</span> : <span>No order number</span>}
							<span aria-hidden>·</span>
							<span>{order.date ? formatDay(order.date) : "No date"}</span>
							<span aria-hidden>·</span>
							<span>
								{units} {units === 1 ? "item" : "items"}
							</span>
						</DialogDescription>
					</div>
					<Button size="icon-sm" variant="ghost" aria-label="Edit retailer, number and date" onClick={() => setEditing(true)}>
						<Pencil />
					</Button>
				</DialogHeader>
			)}

			<ul className="flex flex-col border-y">
				{order.lines.map((line) => (
					<OrderLineRow key={`${line.app}-${line.id}`} line={line} />
				))}
			</ul>

			{adding ? (
				<AddLine order={order} onDone={() => setAdding(false)} />
			) : (
				<div className="border-b px-4 py-2">
					<Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
						<Plus /> Add an item
					</Button>
				</div>
			)}

			<dl className="text-body flex flex-col gap-1 p-4" data-testid="order-total">
				{saved.size > 0 && (
					<div className="text-muted-foreground flex justify-between">
						<dt>Saved</dt>
						<dd className="tabular-nums">{formatAmounts(saved)}</dd>
					</div>
				)}
				<div className="flex justify-between font-semibold">
					<dt>Total</dt>
					<dd className="tabular-nums">{paid.size ? formatAmounts(paid) : "—"}</dd>
				</div>
				{unpriced > 0 && (
					<p className="text-meta text-muted-foreground text-right">
						{unpriced === order.lines.length ? "No prices on this order" : `Leaves out ${unpriced} ${unpriced === 1 ? "line" : "lines"} with no price`}
					</p>
				)}
			</dl>
		</>
	);
}

/** "YYYY-MM-DD" for a date field, the day as saved (UTC, see orderDay). */
const dayValue = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : "");
/** A picked day, saved at UTC noon so it reads as that day everywhere. */
const fromDayValue = (value: string) => (value ? new Date(`${value}T12:00:00.000Z`) : null);

/** Retailer, order number and date, for every line of the order at once. */
function HeaderForm({ order, onRekey, onDone }: { order: Order; onRekey: (from: string, to: string) => void; onDone: () => void }) {
	const queryClient = useQueryClient();
	const edit = useEditOrderHeader();
	const [retailer, setRetailer] = useState(order.retailer);
	const [orderNumber, setOrderNumber] = useState(order.orderNumber ?? "");
	const [day, setDay] = useState(dayValue(order.date));

	async function submit(event: FormEvent) {
		event.preventDefault();
		const header = { retailer: retailer.trim(), orderNumber: orderNumber.trim() || null, orderedAt: fromDayValue(day) };
		if (!header.retailer) return;
		try {
			await edit.mutateAsync({ ...header, lines: order.lines.map((l) => ({ app: l.app, id: l.id })) });
			const to = keyAfter(header, order.lines[0]);
			if (to !== order.key) onRekey(order.key, to);
			await queryClient.invalidateQueries();
			onDone();
		} catch {
			// The mutation already showed a toast.
		}
	}

	return (
		<form onSubmit={submit} className="flex flex-col gap-3 p-4 pr-12">
			<DialogTitle className="text-heading">Edit order</DialogTitle>
			<div className="grid grid-cols-2 gap-2">
				<div className="col-span-2 flex flex-col gap-1">
					<Label htmlFor="order-retailer" className="text-meta text-muted-foreground">
						Retailer
					</Label>
					<Input id="order-retailer" value={retailer} onChange={(e) => setRetailer(e.target.value)} autoFocus />
				</div>
				<div className="flex min-w-0 flex-col gap-1">
					<Label htmlFor="order-number" className="text-meta text-muted-foreground">
						Order #
					</Label>
					<Input id="order-number" className="font-mono" spellCheck={false} value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
				</div>
				<div className="flex min-w-0 flex-col gap-1">
					<Label htmlFor="order-date" className="text-meta text-muted-foreground">
						Date
					</Label>
					<Input id="order-date" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
				</div>
			</div>
			<div className="flex justify-end gap-2">
				<Button type="button" variant="ghost" size="sm" onClick={onDone}>
					Cancel
				</Button>
				<Button type="submit" size="sm" loading={edit.isPending} disabled={!retailer.trim()}>
					Save
				</Button>
			</div>
		</form>
	);
}

/** "1", "2 × $69.99", or "2 × 6-pack · $18.00 a pack". */
function quantityLine(line: OrderLine) {
	const price = !line.unitPriceCents ? null : money(line.unitPriceCents, line.currency);
	if (line.packSize > 1) return price ? `${packLabel(line)} · ${price} a pack` : packLabel(line);
	return price && line.quantity > 1 ? `${line.quantity} × ${price}` : String(line.quantity);
}

function OrderLineRow({ line }: { line: OrderLine }) {
	const unit = useVolumeUnit();
	const [editing, setEditing] = useState(false);
	const tile = lineTile(line, unit);
	const variant = lineVariant(line, unit);
	const app = getApp(line.app)!;
	const off = percentOff(line);
	const name = tile.label ?? tile.title;
	return (
		<li className="border-b last:border-b-0" data-testid="order-line">
			<div className="flex items-center gap-3 px-4 py-3">
				<Link
					href={itemHref(line)}
					aria-label={`${name}, open in ${app.name}`}
					className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:shadow-[var(--focus-ring)]"
				>
					<Thumb content={tile} className="size-14 rounded-xl" />
					<span className="flex min-w-0 flex-1 flex-col">
						<span className="text-label truncate font-semibold group-hover:underline">{name}</span>
						<span className="text-meta text-muted-foreground truncate">{variant && name.includes(variant) ? tile.subtitle : (variant ?? tile.subtitle)}</span>
						<span className="text-meta text-muted-foreground mt-0.5 flex items-center gap-1.5">
							<AppChip app={app} className="size-4 rounded-[5px]" />
							{app.name}
							<ArrowUpRight className="size-3" />
						</span>
					</span>
				</Link>
				<span className="flex shrink-0 flex-col items-end text-right">
					<span className="text-label font-semibold tabular-nums">
						{/* $0 on an order with other lines: it came in the box. */}
						{line.unitPriceCents == null ? "No price" : line.unitPriceCents === 0 ? "Included" : money(line.unitPriceCents * line.quantity, line.currency)}
					</span>
					<span className="text-meta text-muted-foreground tabular-nums">{quantityLine(line)}</span>
					{line.listPriceCents != null && off != null && (
						<span className="text-meta tabular-nums text-[oklch(0.5_0.12_150)]">
							<s className="text-muted-foreground">{money(line.listPriceCents, line.currency)}</s> {off}% off
						</span>
					)}
				</span>
				<Button size="icon-sm" variant="ghost" aria-label={`Edit ${name}`} aria-expanded={editing} onClick={() => setEditing((e) => !e)}>
					<Pencil />
				</Button>
			</div>
			{editing && <LineForm line={line} onDone={() => setEditing(false)} />}
		</li>
	);
}

/** A line's count, pack and prices, and taking it off the order. */
function LineForm({ line, onDone }: { line: OrderLine; onDone: () => void }) {
	const edit = useEditOrderLine();
	const remove = useRemoveOrderLine();
	const bathroom = line.app === "bathroom";
	const [quantity, setQuantity] = useState(line.quantity);
	const [packSize, setPackSize] = useState(line.packSize);
	const [unitPriceCents, setUnitPrice] = useState(line.unitPriceCents);
	const [listPriceCents, setListPrice] = useState(line.listPriceCents);
	const ref = { app: line.app, id: line.id };
	const pack = packSize > 1;

	async function submit(event: FormEvent) {
		event.preventDefault();
		try {
			await edit.mutateAsync({
				ref,
				input: { quantity, unitPriceCents, listPriceCents, ...(line.app === "closet" && { packSize }) },
			});
			onDone();
		} catch {
			// The mutation already showed a toast.
		}
	}

	async function takeOff() {
		try {
			await remove.mutateAsync(ref);
			toast.success(bathroom ? "Taken off the order · its units are still in stock" : "Taken off the order");
		} catch {
			// The mutation already showed a toast.
		}
	}

	return (
		<form onSubmit={submit} className="bg-muted/40 flex flex-col gap-2.5 px-4 pt-1 pb-3">
			<div className="flex flex-wrap items-center gap-2">
				{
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
				}
				{line.app === "closet" && (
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
				{
					<>
						<span className="text-meta text-muted-foreground">{pack ? "a pack, was" : "each, was"}</span>
						<PriceInput
							label={pack ? "Original price per pack" : "Original price per unit"}
							placeholder="Original"
							cents={listPriceCents}
							onChange={setListPrice}
						/>
					</>
				}
			</div>
			{bathroom && quantity !== line.quantity && (
				<p className="text-meta text-muted-foreground">
					{quantity > line.quantity
						? `${quantity - line.quantity} more go into stock, sealed.`
						: `${line.quantity - quantity} sealed ${line.quantity - quantity === 1 ? "one comes" : "ones come"} off stock. Opened or used-up ones stay.`}
				</p>
			)}
			<div className="flex items-center gap-2">
				<Button type="button" size="sm" variant="ghost" className="text-destructive" loading={remove.isPending} onClick={takeOff}>
					<Trash /> Take off the order
				</Button>
				<span className="flex-1" />
				<Button type="button" size="sm" variant="ghost" onClick={onDone}>
					Cancel
				</Button>
				<Button type="submit" size="sm" loading={edit.isPending}>
					Save
				</Button>
			</div>
		</form>
	);
}

/** Adding an item to this order: pick it, then it joins with a count of one, ready for its price. */
function AddLine({ order, onDone }: { order: Order; onDone: () => void }) {
	const add = useAddOrderLine();
	const taken = new Set(order.lines.map((l) => `${l.app}:${l.item.id}`));
	return (
		<div className="border-b p-4">
			<ItemPicker
				exclude={taken}
				onCancel={onDone}
				onPick={async (picked) => {
					try {
						await add.mutateAsync({
							app: picked.app,
							itemId: picked.item.id,
							retailer: order.retailer,
							orderNumber: order.orderNumber,
							orderedAt: order.date,
							quantity: 1,
						});
						toast.success("Added · set its price with the pencil");
						onDone();
					} catch {
						// The mutation already showed a toast.
					}
				}}
				pending={add.isPending}
			/>
		</div>
	);
}

export { dayValue, fromDayValue };
export const todayValue = () => format(new Date(), "yyyy-MM-dd");
