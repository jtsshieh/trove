import type { Route } from "next";

/** What an order line says about the order it belongs to. */
export interface OrderRef {
	retailer?: string | null;
	orderNumber?: string | null;
	orderedAt?: Date | null;
}

const slug = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "-");

/**
 * The calendar day a line was ordered on. Dates are saved as local midnight or UTC
 * noon, both of which fall on the intended day in UTC, so UTC keeps the server and
 * every browser agreeing.
 */
export const orderDay = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Which order a line belongs to: its retailer and order number, or for a line
 * with no number (a store receipt), its retailer and day. Null when there's too
 * little to tell, so the line stands alone.
 */
export function orderKey({ retailer, orderNumber, orderedAt }: OrderRef): string | null {
	if (!retailer?.trim()) return null;
	if (orderNumber?.trim()) return `${slug(retailer)}~${orderNumber.trim()}`;
	if (orderedAt) return `${slug(retailer)}~@${orderDay(orderedAt)}`;
	return null;
}

/** The Orders app, opened on one order. */
export const orderHref = (key: string) => `/orders?${new URLSearchParams({ order: key })}` as Route;
