import { z } from "zod";

import { EssentialKind, ProvisionSection } from "@/generated/prisma/enums";

/**
 * One picked item to provision. The Essentials layer is item-polymorphic: each pick
 * names its source app via `kind` and the polymorphic FK value via `itemId` (a
 * bathroom variant / electronic / document id). The service spreads these through
 * `essentialItemFk(kind, itemId)` to materialise a provision.
 */
export const essentialItemPickSchema = z.object({
	kind: z.nativeEnum(EssentialKind),
	itemId: z.string(),
});

export const createEssentialProvisionsSchema = z.object({
	items: z.array(essentialItemPickSchema).min(1),
	section: z.nativeEnum(ProvisionSection).default(ProvisionSection.Universal),
	day: z.coerce.date().optional(),
	/** Place the new provisions directly inside a trip sub-group. */
	tripEssentialGroupId: z.string().nullish(),
});

/** Move a provision into/out of a sub-group (or just reorder) within its app. */
export const moveEssentialProvisionSchema = z.object({
	tripEssentialGroupId: z.string().nullish(),
	dayOrder: z.string(),
});

export const changeEssentialProvisionDayOrderSchema = z.object({
	dayOrder: z.string(),
});

/**
 * A sub-group is created WITH its first members, never empty: a sub-group has no app
 * of its own (its app is the app of the items inside it), so an empty one can't be
 * placed in the right lane. Members are on-trip provisions moved in (`provisionIds`)
 * and/or catalog items added straight into it (`items`).
 */
export const createTripEssentialGroupSchema = z
	.object({
		name: z.string().min(1),
		provisionIds: z.array(z.string()).default([]),
		items: z.array(essentialItemPickSchema).default([]),
	})
	.refine((v) => v.provisionIds.length + v.items.length > 0, { message: "A group needs at least one item" });

export const renameTripEssentialGroupSchema = z.object({
	name: z.string().min(1),
});

export const importEssentialGroupSchema = z.object({
	groupId: z.string(),
});

/**
 * Decant a toiletry into one of the user's travel bottles for this trip (or
 * take it back out of one, `containerId` null). `fillMl` is how much goes in.
 */
export const setDecantSchema = z.object({
	containerId: z.string().nullable(),
	fillMl: z.number().positive().max(10_000).nullish(),
});

export type EssentialItemPick = z.infer<typeof essentialItemPickSchema>;
export type CreateEssentialProvisionsInput = z.infer<typeof createEssentialProvisionsSchema>;
/**
 * What the CLIENT sends: defaulted/coerced fields (section, day) are optional here
 * because the server fills them in during parse. Use for the api fetch fn param.
 */
export type CreateEssentialProvisionsBody = z.input<typeof createEssentialProvisionsSchema>;
export type MoveEssentialProvisionInput = z.infer<typeof moveEssentialProvisionSchema>;
export type ChangeEssentialProvisionDayOrderInput = z.infer<typeof changeEssentialProvisionDayOrderSchema>;
export type CreateTripEssentialGroupInput = z.infer<typeof createTripEssentialGroupSchema>;
export type CreateTripEssentialGroupBody = z.input<typeof createTripEssentialGroupSchema>;
export type RenameTripEssentialGroupInput = z.infer<typeof renameTripEssentialGroupSchema>;
export type ImportEssentialGroupInput = z.infer<typeof importEssentialGroupSchema>;
export type SetDecantInput = z.infer<typeof setDecantSchema>;
