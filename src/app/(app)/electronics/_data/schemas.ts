import { DeviceType, ElectronicKind, PrinterTech } from "@/generated/prisma/enums";
import { z } from "zod";

import { itemImagesSchema } from "@/lib/item-images";
import { itemArchiveFields } from "@/lib/domains/places/schemas";

const kindSchema = z.enum(Object.values(ElectronicKind) as [ElectronicKind, ...ElectronicKind[]]);
const deviceTypeSchema = z.enum(Object.values(DeviceType) as [DeviceType, ...DeviceType[]]);
const printTechSchema = z.enum(Object.values(PrinterTech) as [PrinterTech, ...PrinterTech[]]);

/** One order an item's units came from. Edits send the whole list, which replaces the old one. */
export const electronicOrderSchema = z.object({
	retailer: z.string().trim().min(1).max(80),
	orderNumber: z.string().trim().max(80).nullish(),
	orderedAt: z.date().nullish(),
	quantity: z.number().int().min(1).max(999),
	unitPriceCents: z.number().int().min(0).max(10_000_000).nullish(),
	listPriceCents: z.number().int().min(0).max(10_000_000).nullish(),
	currency: z
		.string()
		.regex(/^[A-Z]{3}$/)
		.optional(),
});
export type ElectronicOrderInput = z.infer<typeof electronicOrderSchema>;

/** A charger's or power bank's ports of one connector type (2 × USB-C). */
export const electronicPortSchema = z.object({
	connector: z.string().trim().min(1).max(40),
	count: z.number().int().min(1).max(99),
});
export type ElectronicPortInput = z.infer<typeof electronicPortSchema>;

/** The fields create and edit share; `name` and `kind` are required on create. */
const electronicFields = {
	brand: z.string().optional(),
	line: z.string().nullish(),
	model: z.string().optional(),
	color: z.string().nullish(),
	/** One serial per unit, in order; blanks are units without one. */
	serials: z.array(z.string().trim().max(120)).max(999).optional(),
	acquiredAt: z.date().nullish(),
	...itemArchiveFields,
	quantity: z.number().int().min(1).max(999).optional(),
	notes: z.string().optional(),
	images: itemImagesSchema.optional(),
	wattage: z.number().positive().max(10_000).nullish(),
	capacityMah: z.number().int().positive().max(1_000_000).nullish(),
	capacityWh: z.number().positive().max(10_000).nullish(),
	connectorA: z.string().max(40).nullish(),
	connectorB: z.string().max(40).nullish(),
	lengthM: z.number().positive().max(100).nullish(),
	storageGb: z.number().int().positive().max(1_000_000).nullish(),
	deviceType: deviceTypeSchema.nullish(),
	chip: z.string().max(80).nullish(),
	ramGb: z.number().int().positive().max(100_000).nullish(),
	screenIn: z.number().positive().max(200).nullish(),
	year: z.number().int().min(1970).max(2100).nullish(),
	caseMm: z.number().int().positive().max(100).nullish(),
	cellular: z.boolean().nullish(),
	printTech: printTechSchema.nullish(),
	ink: z.string().max(120).nullish(),
	features: z.string().max(500).nullish(),
	ports: z.array(electronicPortSchema).max(20).optional(),
	orders: z.array(electronicOrderSchema).max(50).optional(),
};

export const createElectronicSchema = z.object({
	name: z.string().min(1, "Enter a name"),
	kind: kindSchema,
	...electronicFields,
});

export const editElectronicSchema = z.object({
	name: z.string().min(1, "Enter a name").optional(),
	kind: kindSchema.optional(),
	...electronicFields,
});

/**
 * Drag-to-reorder an electronic. The client (controlled @dnd-kit board) computes
 * the new lexorank from the electronic's final neighbours and sends it directly.
 */
export const changeElectronicOrderSchema = z.object({
	order: z.string(),
});

/** Body for the LLM scan-to-fill route: the uploaded image's storage key. */
export const scanElectronicImageSchema = z.object({
	imageKey: z.string(),
});

/** Associate an accessory with a device — iPad ↔ Apple Pencil / Magic Keyboard. */
export const createElectronicLinkSchema = z.object({
	deviceId: z.string(),
	accessoryId: z.string(),
});

export type CreateElectronicInput = z.infer<typeof createElectronicSchema>;
export type EditElectronicInput = z.infer<typeof editElectronicSchema>;
export type CreateElectronicLinkInput = z.infer<typeof createElectronicLinkSchema>;

/** What the LLM scan returns to prefill the create/edit form. All fields optional. */
export interface ElectronicScanSuggestion {
	name?: string;
	kind?: ElectronicKind;
	brand?: string;
	line?: string;
	model?: string;
	wattage?: number;
}
