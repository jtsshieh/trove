"use client";

import { format } from "date-fns";
import { Plus, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

/** One order an item's units came from, as the form holds it. */
export interface OrderDraft {
	retailer: string;
	orderNumber?: string | null;
	orderedAt?: Date | null;
	quantity: number;
	/** What one unit cost, in cents, after discounts. */
	unitPriceCents?: number | null;
	/** What one unit cost before any sale or discount, in cents. */
	listPriceCents?: number | null;
	currency?: string;
}

const money = (cents: number, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);

/** How much below its original price a unit sold, as a whole percent, or null. */
export function percentOff(order: Pick<OrderDraft, "unitPriceCents" | "listPriceCents">): number | null {
	const { unitPriceCents: paid, listPriceCents: list } = order;
	if (paid == null || !list || paid >= list) return null;
	return Math.round((1 - paid / list) * 100);
}

/** "$58.00 in all · $14.00 off", or null when no prices were entered. */
export function ordersTotal(orders: readonly OrderDraft[]): string | null {
	const priced = orders.filter((o) => o.unitPriceCents != null);
	if (!priced.length) return null;
	const currency = priced[0].currency;
	const cents = priced.reduce((sum, o) => sum + (o.unitPriceCents ?? 0) * o.quantity, 0);
	const saved = priced.reduce((sum, o) => sum + Math.max(0, (o.listPriceCents ?? 0) - (o.unitPriceCents ?? 0)) * o.quantity, 0);
	return saved ? `${money(cents, currency)} in all · ${money(saved, currency)} off` : `${money(cents, currency)} in all`;
}

/**
 * The orders an item came from: retailer, order number, date, how many and what
 * each cost. Each row edits in place; the list is saved as a whole with the item.
 */
export function OrdersField({
	value,
	onChange,
	disabled,
	className,
}: {
	value: readonly OrderDraft[];
	onChange: (orders: OrderDraft[]) => void;
	disabled?: boolean;
	className?: string;
}) {
	const set = (i: number, patch: Partial<OrderDraft>) => onChange(value.map((o, j) => (j === i ? { ...o, ...patch } : o)));
	const total = ordersTotal(value);
	return (
		<div className={cn("flex flex-col gap-2", className)}>
			{value.map((order, i) => (
				<div key={i} className="bg-muted/40 grid grid-cols-[1fr_1fr_auto] gap-2 rounded-lg p-2 sm:grid-cols-[1.2fr_1fr_9.5rem_auto]">
					<Input
						aria-label="Retailer"
						placeholder="Retailer"
						disabled={disabled}
						value={order.retailer}
						onChange={(e) => set(i, { retailer: e.target.value })}
					/>
					<Input
						aria-label="Order number"
						placeholder="Order #"
						disabled={disabled}
						spellCheck={false}
						className="font-mono"
						value={order.orderNumber ?? ""}
						onChange={(e) => set(i, { orderNumber: e.target.value || null })}
					/>
					<Input
						type="date"
						aria-label="Order date"
						disabled={disabled}
						className="col-span-2 sm:col-span-1"
						value={order.orderedAt ? format(order.orderedAt, "yyyy-MM-dd") : ""}
						onChange={(e) => set(i, { orderedAt: e.target.value ? new Date(`${e.target.value}T00:00:00`) : null })}
					/>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						disabled={disabled}
						aria-label="Remove this order"
						className="row-start-1 col-start-3 sm:col-start-4"
						onClick={() => onChange(value.filter((_, j) => j !== i))}
					>
						<X />
					</Button>
					<div className="col-span-3 flex flex-wrap items-center gap-2 sm:col-span-4">
						<InputGroup className="w-24">
							<InputGroupAddon>
								<InputGroupText>Qty</InputGroupText>
							</InputGroupAddon>
							<InputGroupInput
								aria-label="Quantity"
								type="number"
								inputMode="numeric"
								min={1}
								disabled={disabled}
								value={order.quantity}
								onChange={(e) => set(i, { quantity: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
							/>
						</InputGroup>
						<PriceInput
							label="Price paid per unit"
							disabled={disabled}
							cents={order.unitPriceCents ?? null}
							onChange={(unitPriceCents) => set(i, { unitPriceCents })}
						/>
						<span className="text-meta text-muted-foreground">each, was</span>
						<PriceInput
							label="Original price per unit"
							placeholder="Original"
							disabled={disabled}
							cents={order.listPriceCents ?? null}
							onChange={(listPriceCents) => set(i, { listPriceCents })}
						/>
						{percentOff(order) != null && <span className="text-meta text-muted-foreground tabular-nums">{percentOff(order)}% off</span>}
					</div>
				</div>
			))}
			<div className="flex items-center gap-3">
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={disabled}
					onClick={() => onChange([...value, { retailer: value.at(-1)?.retailer ?? "", quantity: 1 }])}
				>
					<Plus />
					Add order
				</Button>
				{total && <span className="text-meta text-muted-foreground">{total}</span>}
			</div>
		</div>
	);
}

/** A dollar amount typed freely ("29", "29.5"), stored as whole cents. */
function PriceInput({
	cents,
	onChange,
	label,
	placeholder = "0.00",
	disabled,
}: {
	cents: number | null;
	onChange: (cents: number | null) => void;
	label: string;
	placeholder?: string;
	disabled?: boolean;
}) {
	const shown = cents == null ? "" : (cents / 100).toFixed(2);
	const [draft, setDraft] = useState(shown);
	const [synced, setSynced] = useState(cents);
	if (synced !== cents) {
		setSynced(cents);
		setDraft(shown);
	}
	return (
		<InputGroup className="w-32">
			<InputGroupAddon>
				<InputGroupText>$</InputGroupText>
			</InputGroupAddon>
			<InputGroupInput
				aria-label={label}
				inputMode="decimal"
				placeholder={placeholder}
				disabled={disabled}
				value={draft}
				onChange={(e) => {
					setDraft(e.target.value);
					const v = e.target.value.replace(/[$,\s]/g, "");
					if (!v) onChange(null);
					else if (/^\d+(\.\d{0,2})?$/.test(v)) {
						const next = Math.round(Number(v) * 100);
						setSynced(next);
						onChange(next);
					}
				}}
				onBlur={() => setDraft(cents == null ? "" : (cents / 100).toFixed(2))}
			/>
		</InputGroup>
	);
}
