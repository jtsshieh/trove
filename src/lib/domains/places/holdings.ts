import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";
import { ItemNature, HoldingState, MovementKind, type ItemDomain } from "@/generated/prisma/enums";
import type { Movement, Prisma } from "@/generated/prisma/client";

import { anchorOf, sameAnchor, type Anchor } from "./anchor";
import type { TransitionInput } from "./holding-schemas";

/**
 * Inventory as the state manager: where each item's units are (holdings), what
 * state they're in, and the log of every change (movements). An item's own
 * record only says what it is; this says where it is.
 *
 * Bathroom consumables and towels are tracked per unit (ItemUnit) and keep
 * their own flow; the board shows their counts but doesn't move them.
 */

type Tx = Prisma.TransactionClient;

/** Everything needed to draw an item's tile, per section. */
export const tileInclude = {
	clothing: { include: { ...itemImagesInclude, brand: { select: { logoKey: true } } } },
	electronic: {
		include: {
			...itemImagesInclude,
			brand: { select: { logoKey: true } },
			asAccessory: { select: { device: { select: { name: true, line: true } } } },
		},
	},
	gear: { include: itemImagesInclude },
	furniture: {
		include: {
			...itemImagesInclude,
			forPiece: { select: { name: true, line: true } },
			accessories: { select: { name: true, line: true, item: { select: { id: true } } }, orderBy: { order: "asc" } },
		},
	},
	luggage: { include: itemImagesInclude },
	container: { include: itemImagesInclude },
	document: true,
	bathroomProduct: {
		include: {
			...itemImagesInclude,
			brand: { select: { logoKey: true } },
			forProduct: { select: { name: true, line: true } },
		},
	},
	// Sizes, for a supply's tile ("2 sizes").
	variants: { select: { label: true, capacityMl: true, weightG: true, count: true, imageKey: true }, orderBy: { order: "asc" } },
} as const satisfies Prisma.ItemInclude;

/** The board's items: their tiles and where their units are. */
const itemInclude = { ...tileInclude, holdings: { orderBy: { since: "asc" } } } as const satisfies Prisma.ItemInclude;

export type BoardItem = Prisma.ItemGetPayload<{ include: typeof itemInclude }>;

/** The section record behind an item, whichever section it's in. */
function sourceOf(item: BoardItem) {
	return item.clothing ?? item.electronic ?? item.gear ?? item.furniture ?? item.luggage ?? item.container ?? item.document ?? item.bathroomProduct;
}

/**
 * How many units an item has in all. Sections that count copies (two pairs of
 * the same socks) say so; a document or a bathroom appliance is one thing.
 */
export function totalUnits(item: Sourced): number {
	const source = item.clothing ?? item.electronic ?? item.gear ?? item.furniture ?? item.luggage ?? item.container ?? item.document ?? item.bathroomProduct;
	return source && "quantity" in source && typeof source.quantity === "number" ? source.quantity : 1;
}

/** Any item with its section records, however much of them was read. */
type Sourced = Record<"clothing" | "electronic" | "gear" | "furniture" | "luggage" | "container" | "document" | "bathroomProduct", object | null>;

/** Supplies (consumables and towels) count their units elsewhere, so they stay off the holdings board. */
function tracksHoldings(item: BoardItem): boolean {
	return item.nature === ItemNature.Durable;
}

/** The section table and its key column, for changing an item's own unit count. */
const SECTION: Record<ItemDomain, { key: keyof BoardItem; table: string } | null> = {
	Clothing: { key: "clothingId", table: "clothing" },
	Electronic: { key: "electronicId", table: "electronic" },
	Gear: { key: "gearId", table: "gear" },
	Furniture: { key: "furnitureId", table: "furniture" },
	Luggage: { key: "luggageId", table: "luggage" },
	Container: { key: "containerId", table: "container" },
	Document: { key: "documentId", table: "document" },
	BathroomProduct: { key: "bathroomProductId", table: "bathroomProduct" },
};

/**
 * The Inventory board: every place, and every durable item with where its units
 * are and how many aren't placed yet. Archived items are left off. Consumables
 * and towels are counted per unit, so the board reads them from Bathroom's stock.
 * Attached items have no rows of their own: they come in `attached`, and show
 * inside their host's row, at its place.
 */
export async function getBoard(userId: string) {
	const [places, items] = await Promise.all([
		prisma.place.findMany({ where: { userId }, orderBy: { order: "asc" } }),
		prisma.item.findMany({ where: { userId }, include: itemInclude }),
	]);

	const shown = items
		.filter((item) => {
			const source = sourceOf(item);
			return source && !source.archivedAt && tracksHoldings(item);
		})
		.map((item) => {
			const total = totalUnits(item);
			const placed = item.holdings.reduce((sum, h) => sum + h.quantity, 0);
			return { ...item, total, unsorted: item.attachedToId ? 0 : Math.max(0, total - placed) };
		});

	return { places, entries: shown.filter((e) => !e.attachedToId), attached: shown.filter((e) => e.attachedToId) };
}

/**
 * Where each of a user's items is kept, by its own record's id (a clothing,
 * gear or bathroom product id): the one place holding all of its units that
 * aren't checked out. Items split across places, partly unsorted or not placed
 * yet are left out. Item apps badge and filter by this, since holdings are the
 * only record of where things are.
 */
export async function getItemPlaces(userId: string): Promise<Record<string, string>> {
	const items = await prisma.item.findMany({
		where: { userId, OR: [{ holdings: { some: {} } }, { attachedToId: { not: null } }] },
		select: {
			id: true,
			attachedToId: true,
			clothingId: true,
			electronicId: true,
			gearId: true,
			furnitureId: true,
			luggageId: true,
			containerId: true,
			documentId: true,
			bathroomProductId: true,
			// Sections that count copies; the rest are one thing each.
			clothing: { select: { quantity: true } },
			electronic: { select: { quantity: true } },
			gear: { select: { quantity: true } },
			furniture: { select: { quantity: true } },
			luggage: { select: { quantity: true } },
			container: { select: { quantity: true } },
			holdings: { select: { placeId: true, state: true, quantity: true } },
		},
	});

	// Where each item is, by its registry id; an attached one is where its host is.
	const byItem = new Map<string, string>();
	for (const item of items) {
		const total = (item.clothing ?? item.electronic ?? item.gear ?? item.furniture ?? item.luggage ?? item.container)?.quantity ?? 1;
		const placed = item.holdings.reduce((sum, h) => sum + h.quantity, 0);
		const kept = new Set(item.holdings.filter((h) => h.state !== HoldingState.Out).map((h) => h.placeId));
		if (placed >= total && kept.size === 1) byItem.set(item.id, [...kept][0]);
	}
	const places: Record<string, string> = {};
	for (const item of items) {
		const id =
			item.clothingId ??
			item.electronicId ??
			item.gearId ??
			item.furnitureId ??
			item.luggageId ??
			item.containerId ??
			item.documentId ??
			item.bathroomProductId;
		const place = byItem.get(item.attachedToId ?? item.id);
		if (id && place) places[id] = place;
	}
	return places;
}

async function requireItem(tx: Tx | typeof prisma, userId: string, itemId: string) {
	const item = await tx.item.findUnique({ where: { id: itemId }, include: itemInclude });
	if (item?.userId !== userId) throw new ApiError(404, "Item not found");
	if (!tracksHoldings(item)) throw new ApiError(400, "Supplies move on the Stock and Laundry tabs");
	if (item.attachedToId) throw new ApiError(400, "It's attached to something: move that, or detach it first");
	return item;
}

export async function requirePlaceName(tx: Tx, userId: string, placeId: string) {
	const place = await tx.place.findUnique({ where: { id: placeId }, select: { userId: true, name: true } });
	if (place?.userId !== userId) throw new ApiError(404, "Place not found");
	return place.name;
}

/**
 * Take `quantity` units off a holding, or off the item's unsorted units when
 * `holdingId` is null. Returns what they were (place and state) for the log.
 */
async function takeUnits(tx: Tx, item: BoardItem, holdingId: string | null, quantity: number) {
	if (holdingId === null) {
		const placed = item.holdings.reduce((sum, h) => sum + h.quantity, 0);
		if (totalUnits(item) - placed < quantity) throw new ApiError(400, "There aren't that many unsorted");
		return { placeId: null, placeName: null, state: null, outTo: null };
	}
	const holding = item.holdings.find((h) => h.id === holdingId);
	if (!holding) throw new ApiError(404, "That holding is gone; reload and try again");
	if (holding.quantity < quantity) throw new ApiError(400, `Only ${holding.quantity} there`);
	if (holding.quantity === quantity) await tx.holding.delete({ where: { id: holding.id } });
	else await tx.holding.update({ where: { id: holding.id }, data: { quantity: { decrement: quantity } } });
	const place = await tx.place.findUnique({ where: { id: holding.placeId }, select: { name: true } });
	return { placeId: holding.placeId, placeName: place?.name ?? null, state: holding.state, outTo: holding.outTo };
}

/** Add units to a place in a state, joining a holding that already matches. */
export async function putUnits(tx: Tx, itemId: string, placeId: string, state: HoldingState, quantity: number, out?: { outTo: string; dueAt: Date | null }) {
	const match = await tx.holding.findFirst({ where: { itemId, placeId, state, outTo: out?.outTo ?? null } });
	if (match) await tx.holding.update({ where: { id: match.id }, data: { quantity: { increment: quantity }, dueAt: out ? out.dueAt : undefined } });
	else await tx.holding.create({ data: { itemId, placeId, state, quantity, outTo: out?.outTo ?? null, dueAt: out?.dueAt ?? null } });
}

/** Change the item's own unit count, for sections that keep one. */
async function adjustTotal(tx: Tx, item: BoardItem, delta: number) {
	const section = SECTION[item.domain];
	const id = section ? (item[section.key] as string | null) : null;
	const source = sourceOf(item);
	if (!section || !id || !source || !("quantity" in source)) return;
	// Each section's delegate has the same update shape for its quantity.
	const delegate = (tx as unknown as Record<string, { update: (args: unknown) => Promise<unknown> }>)[section.table];
	await delegate.update({ where: { id }, data: { quantity: Math.max(0, source.quantity + delta) } });
}

/**
 * A host takes what's attached to it along: when its change moved where its
 * attached things are (its anchor), each gets a row of its own, linked to the
 * host's, so the log shows one line ("with Desktop, Cable Tray") and each item's
 * history shows its part.
 */
async function carryAttached(tx: Tx, userId: string, item: BoardItem, before: Anchor | null, logged: Movement) {
	const attached = await tx.item.findMany({
		where: { attachedToId: item.id },
		select: {
			id: true,
			clothing: true,
			electronic: true,
			gear: true,
			furniture: true,
			luggage: true,
			container: true,
			document: true,
			bathroomProduct: true,
		},
	});
	if (!attached.length) return;
	const after = anchorOf(await tx.holding.findMany({ where: { itemId: item.id } }));
	if (sameAnchor(before, after)) return;
	for (const part of attached) {
		await tx.movement.create({
			data: {
				kind: logged.kind,
				itemId: part.id,
				userId,
				quantity: totalUnits(part),
				reason: logged.reason,
				fromPlaceId: logged.fromPlaceId,
				fromLabel: logged.fromLabel,
				fromState: logged.fromState,
				toPlaceId: logged.toPlaceId,
				toLabel: logged.toLabel,
				toState: logged.toState,
				withId: logged.id,
				hostId: item.id,
			},
		});
	}
}

/** Make one change from the board, and log it. */
export async function transition(userId: string, input: TransitionInput) {
	return prisma.$transaction(async (tx) => {
		await applyTransition(tx, userId, input);
		return { ok: true as const };
	});
}

/**
 * Make many changes at once (move everything selected to the dorm, check a
 * trip's things back in): all of them or none, each logged as its own movement.
 */
export async function bulkTransition(userId: string, changes: TransitionInput[]) {
	return prisma.$transaction(
		async (tx) => {
			for (const change of changes) await applyTransition(tx, userId, change);
			return { ok: true as const, count: changes.length };
		},
		{ timeout: 30_000 },
	);
}

/** One change, inside the caller's transaction (a trip checking out a travel bottle, too). */
export async function applyTransition(tx: Tx, userId: string, input: TransitionInput) {
	const item = await requireItem(tx, userId, input.itemId);
	const log = { itemId: item.id, userId, quantity: input.quantity, reason: input.reason || null };
	const before = anchorOf(item.holdings);
	let logged: Movement;

	switch (input.action) {
		case "move": {
			const holding = item.holdings.find((h) => h.id === input.holdingId);
			if (holding?.placeId === input.toPlaceId && holding.state !== HoldingState.Out) throw new ApiError(400, "It's already there");
			const from = await takeUnits(tx, item, input.holdingId, input.quantity);
			const toLabel = await requirePlaceName(tx, userId, input.toPlaceId);
			await putUnits(tx, item.id, input.toPlaceId, HoldingState.Stored, input.quantity);
			logged = await tx.movement.create({
				data: {
					...log,
					kind: from.placeId === null ? MovementKind.Initial : MovementKind.Move,
					fromPlaceId: from.placeId,
					fromLabel: from.placeName,
					fromState: from.state,
					toPlaceId: input.toPlaceId,
					toLabel,
					toState: HoldingState.Stored,
				},
			});
			break;
		}
		case "checkOut": {
			const from = await takeUnits(tx, item, input.holdingId, input.quantity);
			if (from.state === HoldingState.Out) throw new ApiError(400, "That's already checked out");
			// Checked-out units remember where they go back to.
			const home = from.placeId ?? item.holdings[0]?.placeId;
			if (!home) throw new ApiError(400, "Place it first, so it has somewhere to come back to");
			await putUnits(tx, item.id, home, HoldingState.Out, input.quantity, { outTo: input.outTo, dueAt: input.dueAt ?? null });
			logged = await tx.movement.create({
				data: {
					...log,
					kind: MovementKind.CheckOut,
					fromPlaceId: from.placeId ?? home,
					fromLabel: from.placeName ?? (await requirePlaceName(tx, userId, home)),
					fromState: from.state,
					toState: HoldingState.Out,
					toLabel: input.outTo,
				},
			});
			break;
		}
		case "checkIn": {
			const holding = item.holdings.find((h) => h.id === input.holdingId);
			if (holding?.state !== HoldingState.Out) throw new ApiError(400, "That isn't checked out");
			await takeUnits(tx, item, holding.id, input.quantity);
			const toLabel = await requirePlaceName(tx, userId, input.toPlaceId);
			await putUnits(tx, item.id, input.toPlaceId, HoldingState.Stored, input.quantity);
			logged = await tx.movement.create({
				data: {
					...log,
					kind: MovementKind.CheckIn,
					fromState: HoldingState.Out,
					fromLabel: holding.outTo,
					toPlaceId: input.toPlaceId,
					toLabel,
					toState: HoldingState.Stored,
				},
			});
			break;
		}
		case "usedUp":
		case "missing": {
			const from = await takeUnits(tx, item, input.holdingId, input.quantity);
			// Gone from the count: what's on hand drops with it.
			await adjustTotal(tx, item, -input.quantity);
			logged = await tx.movement.create({
				data: {
					...log,
					kind: input.action === "usedUp" ? MovementKind.UsedUp : MovementKind.Missing,
					fromPlaceId: from.placeId,
					fromLabel: from.placeName,
					fromState: from.state,
				},
			});
			break;
		}
		case "found": {
			const toLabel = await requirePlaceName(tx, userId, input.toPlaceId);
			await putUnits(tx, item.id, input.toPlaceId, HoldingState.Stored, input.quantity);
			await adjustTotal(tx, item, input.quantity);
			logged = await tx.movement.create({ data: { ...log, kind: MovementKind.Found, toPlaceId: input.toPlaceId, toLabel, toState: HoldingState.Stored } });
			break;
		}
	}

	await carryAttached(tx, userId, item, before, logged);
}
