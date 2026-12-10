import type { Gear, Prisma } from "@/generated/prisma/client";
import { api } from "@/lib/api/client";
import type { itemImagesInclude } from "@/lib/item-images";

import type { CreateGearInput, EditGearInput } from "./schemas";

/** A gear item with its photos and the orders it came from. */
export type GearWithOrders = Prisma.GearGetPayload<{
	include: {
		images: (typeof itemImagesInclude)["images"];
		orders: true;
		item: { select: { id: true; nature: true } };
	};
}>;

export const fetchGear = () => api.get<GearWithOrders[]>("/api/gear");

export const createGear = (input: CreateGearInput) => api.post<Gear>("/api/gear", input);

export const editGear = (id: string, input: EditGearInput) => api.patch<Gear>(`/api/gear/${id}`, input);

export const deleteGear = (id: string) => api.del<{ ok: true }>(`/api/gear/${id}`);

export const reorderGear = (id: string, order: string) => api.patch<{ ok: true }>(`/api/gear/${id}/order`, { order });
