import type { Electronic, Prisma } from "@/generated/prisma/client";
import { api } from "@/lib/api/client";

import type { CreateElectronicInput, EditElectronicInput, ElectronicScanSuggestion } from "./schemas";
import type { itemImagesInclude } from "@/lib/item-images";

/** An electronic with its brand, photos, ports, serials, orders and item. */
export type ElectronicWithDetails = Prisma.ElectronicGetPayload<{
	include: {
		brand: true;
		images: (typeof itemImagesInclude)["images"];
		ports: true;
		serials: true;
		orders: true;
		item: { select: { id: true; nature: true } };
	};
}>;

/** Client-side fetch functions for the electronics resource. */

export const fetchElectronics = () => api.get<ElectronicWithDetails[]>("/api/electronics");

export const createElectronic = (input: CreateElectronicInput) => api.post<Electronic>("/api/electronics", input);

export const editElectronic = (id: string, input: EditElectronicInput) => api.patch<Electronic>(`/api/electronics/${id}`, input);

export const deleteElectronic = (id: string) => api.del<{ ok: true }>(`/api/electronics/${id}`);

export const reorderElectronic = (id: string, order: string) => api.patch<{ ok: true }>(`/api/electronics/${id}/order`, { order });

export const scanElectronicImage = (imageKey: string) => api.post<{ suggestion: ElectronicScanSuggestion | null }>("/api/electronics/scan", { imageKey });
