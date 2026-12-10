import type { ItemNature, ItemVariant, Prisma } from "@/generated/prisma/client";
import { api } from "@/lib/api/client";

import type { AddLineInput, EditHeaderInput, EditLineInput, LineRef } from "./schemas";

import type { bathroomProductInclude, clothingInclude, containerInclude, electronicInclude, furnitureInclude, gearInclude } from "./includes";

export type ClothingLineItem = Prisma.ClothingGetPayload<{ include: typeof clothingInclude }>;
export type ElectronicLineItem = Prisma.ElectronicGetPayload<{ include: typeof electronicInclude }>;
export type GearLineItem = Prisma.GearGetPayload<{ include: typeof gearInclude }>;
export type FurnitureLineItem = Prisma.FurnitureGetPayload<{ include: typeof furnitureInclude }>;
export type ContainerLineItem = Prisma.ContainerGetPayload<{ include: typeof containerInclude }>;
export type BathroomLineProduct = Prisma.BathroomProductGetPayload<{ include: typeof bathroomProductInclude }>;
/** A bathroom line is a batch of one size; the product comes with it. */
export type BathroomLineVariant = ItemVariant & { product: BathroomLineProduct & { nature: ItemNature } };
/** A bathroom product with its sizes, for a tile of the product as a whole. */
export type BathroomGapProduct = BathroomLineProduct & { nature: ItemNature; variants: ItemVariant[] };

/** The apps that keep orders. */
export type OrderApp = "closet" | "electronics" | "gear" | "containers" | "home" | "bathroom";

/** An item, tagged with the app that keeps it. */
export type AppItem =
	| { app: "closet"; item: ClothingLineItem }
	| { app: "electronics"; item: ElectronicLineItem }
	| { app: "gear"; item: GearLineItem }
	| { app: "containers"; item: ContainerLineItem }
	| { app: "home"; item: FurnitureLineItem }
	| { app: "bathroom"; item: BathroomLineVariant };

/** One line of an order, from whichever app's table holds it. Prices are per unit (per pack for multipacks). */
export type OrderLine = {
	id: string;
	retailer: string;
	orderNumber: string | null;
	orderedAt: Date | null;
	quantity: number;
	packSize: number;
	unitPriceCents: number | null;
	listPriceCents: number | null;
	currency: string;
	/** A supply's purchase, kept as a batch of its units rather than an order row. */
	batch?: boolean;
} & AppItem;

/** Lines bought together: one retailer, one order number (or one day, for a receipt with none). */
export interface Order {
	key: string;
	retailer: string;
	retailerLogo: string | null;
	orderNumber: string | null;
	/** The earliest line's date. */
	date: Date | null;
	lines: OrderLine[];
}

/** Owned items with no order line at all, per app. */
export interface OrderGaps {
	closet: ClothingLineItem[];
	electronics: ElectronicLineItem[];
	gear: GearLineItem[];
	containers: ContainerLineItem[];
	home: FurnitureLineItem[];
	bathroom: BathroomGapProduct[];
	/** Apps that keep no orders, so can't have gaps: how many items each holds. */
	untracked: { luggage: number; documents: number };
}

/** An item a line can be added for: Bathroom's come from buying in Inventory. */
export type OrderableItem = Exclude<AppItem, { app: "bathroom" }>;

export const fetchOrders = () => api.get<Order[]>("/api/orders");

export const fetchOrderableItems = () => api.get<OrderableItem[]>("/api/orders/items");

export const addOrderLine = (input: AddLineInput) => api.post<{ id: string }>("/api/orders/lines", input);
export const editOrderLine = (ref: LineRef, input: EditLineInput) => api.patch<unknown>(`/api/orders/lines/${ref.app}/${ref.id}`, input);
export const removeOrderLine = (ref: LineRef) => api.del<{ ok: true }>(`/api/orders/lines/${ref.app}/${ref.id}`);
export const editOrderHeader = (input: EditHeaderInput) => api.patch<{ ok: true }>("/api/orders/header", input);

export const fetchOrderGaps = () => api.get<OrderGaps>("/api/orders/gaps");
