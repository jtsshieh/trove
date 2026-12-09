import { z } from "zod";

import { HoldingState } from "@/generated/prisma/enums";

/**
 * One change to where an item is or what state it's in, made from the Places
 * board. Every action takes some units from one holding (or from the item's
 * unsorted units, `holdingId` null) and either puts them somewhere else or takes
 * them off the books (used up, missing). Found adds units back.
 */
export const transitionSchema = z.discriminatedUnion("action", [
	// Put units somewhere: a move between places, or a change between stored and in use.
	z.object({
		action: z.literal("move"),
		itemId: z.string(),
		holdingId: z.string().nullable(),
		quantity: z.number().int().min(1),
		toPlaceId: z.string(),
		toState: z.enum([HoldingState.Stored, HoldingState.InUse]),
		reason: z.string().trim().max(120).nullish(),
	}),
	// Lend or take units out: on a trip, lent to a friend, at the cleaner's.
	z.object({
		action: z.literal("checkOut"),
		itemId: z.string(),
		holdingId: z.string().nullable(),
		quantity: z.number().int().min(1),
		outTo: z.string().trim().min(1, "Say who or what has it").max(80),
		dueAt: z.coerce.date().nullish(),
		reason: z.string().trim().max(120).nullish(),
	}),
	// Bring checked-out units back, to the place they came from or another.
	z.object({
		action: z.literal("checkIn"),
		itemId: z.string(),
		holdingId: z.string(),
		quantity: z.number().int().min(1),
		toPlaceId: z.string(),
		reason: z.string().trim().max(120).nullish(),
	}),
	// Off the books: a consumable finished or broke, or something went missing.
	z.object({
		action: z.enum(["usedUp", "missing"]),
		itemId: z.string(),
		holdingId: z.string().nullable(),
		quantity: z.number().int().min(1),
		reason: z.string().trim().max(120).nullish(),
	}),
	// Units turned up: more than the record says.
	z.object({
		action: z.literal("found"),
		itemId: z.string(),
		quantity: z.number().int().min(1),
		toPlaceId: z.string(),
		toState: z.enum([HoldingState.Stored, HoldingState.InUse]),
		reason: z.string().trim().max(120).nullish(),
	}),
]);

export type TransitionInput = z.infer<typeof transitionSchema>;
export type TransitionAction = TransitionInput["action"];

/** Many changes in one go, from the board's selection: all apply or none do. */
export const bulkTransitionSchema = z.object({ changes: z.array(transitionSchema).min(1).max(500) });

export type BulkTransitionInput = z.infer<typeof bulkTransitionSchema>;
