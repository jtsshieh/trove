import type { Furniture, Prisma } from "@/generated/prisma/client";
import { api } from "@/lib/api/client";
import type { itemImagesInclude } from "@/lib/item-images";

import type { CreateFurnitureInput, EditFurnitureInput } from "./schemas";

/** A furniture item with its photos and the orders it came from. */
export type FurnitureWithOrders = Prisma.FurnitureGetPayload<{
	include: {
		images: (typeof itemImagesInclude)["images"];
		orders: true;
		forPiece: { select: { id: true; name: true; line: true; brandName: true } };
		accessories: { select: { id: true; name: true; line: true; brandName: true } };
		item: { select: { id: true; nature: true } };
	};
}>;

/** How an item is tracked: kept, used up, or through the wash. */
export const setItemNature = (itemId: string, nature: "Durable" | "Consumable" | "Launderable") => api.put(`/api/items/${itemId}/nature`, { nature });

export const fetchFurniture = () => api.get<FurnitureWithOrders[]>("/api/furniture");

export const createFurniture = (input: CreateFurnitureInput) => api.post<Furniture>("/api/furniture", input);

export const editFurniture = (id: string, input: EditFurnitureInput) => api.patch<Furniture>(`/api/furniture/${id}`, input);

export const deleteFurniture = (id: string) => api.del<{ ok: true }>(`/api/furniture/${id}`);

export const reorderFurniture = (id: string, order: string) => api.patch<{ ok: true }>(`/api/furniture/${id}/order`, { order });
