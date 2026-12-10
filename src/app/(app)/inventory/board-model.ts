import type { Holding, Place } from "@/generated/prisma/client";
import { HoldingState, UnitState } from "@/generated/prisma/enums";
import { anchorOf } from "@/lib/domains/places/anchor";
import type { TransitionInput } from "@/lib/domains/places/holding-schemas";
import type { BoardEntry } from "@/lib/places-board";
import type { BathroomProductWithVariants, BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import { UNPLACED } from "@/lib/domains/supplies/schemas";

import { DOMAIN_GROUPS, entryTile } from "./entry-tile";
import type { PlacePath } from "@/lib/place-paths";

/**
 * The board's model, kept out of the components: what each view shows, how
 * many things each place holds, and the changes a selection turns into.
 */

/** What the board is looking at: a place (or a spot inside one), or what has no place yet. What's out has its own tab. */
export type View = { kind: "place"; placeId: string } | { kind: "unplaced" };

export const viewKey = (view: View) => (view.kind === "place" ? view.placeId : view.kind);

/** One line on the board: an item, and the units of it this view covers. */
export interface Row {
	key: string;
	entry: BoardEntry;
	/** The full name, for screen readers; `title` is the short one rows show and sort by. */
	label: string;
	title: string;
	section: string;
	/** The holdings a change to this row acts on; empty for not-placed units. */
	holdings: Holding[];
	quantity: number;
	/** Spots inside the viewed place ("Bedroom › Closet"). */
	spots: string[];
	/** Lowercased text the search matches. */
	haystack: string;
}

export interface Group {
	key: string;
	label: string;
	/** The section's app, for its accent and icon. */
	appId: string;
	rows: Row[];
}

/** One lending on the Out tab: who or what has it, when it's due back, and where it returns to. */
export interface OutRow {
	key: string;
	entry: BoardEntry;
	label: string;
	title: string;
	holding: Holding;
	quantity: number;
	outTo: string;
	due: Date | null;
	overdue: boolean;
	/** Whole days past due (0 when not late). */
	daysLate: number;
	home: string | null;
	haystack: string;
}

export interface OutGroup {
	key: string;
	label: string;
	rows: OutRow[];
	/** The soonest due date in the group. */
	due: Date | null;
	overdue: boolean;
}

export const startOfToday = () => {
	const d = new Date();
	d.setHours(0, 0, 0, 0);
	return d;
};

export const sectionOf = (entry: Pick<BoardEntry, "domain">) => DOMAIN_GROUPS.find((g) => g.domains.includes(entry.domain)) ?? DOMAIN_GROUPS[0];

const units = (holdings: Holding[]) => holdings.reduce((n, h) => n + h.quantity, 0);

/** Every place and the ones inside it, so a place's count takes in its spots. */
function within(paths: PlacePath[], placeId: string) {
	return new Set(paths.filter((p) => p.chain.includes(placeId)).map((p) => p.id));
}

/** A place's own ids: with its spots (and theirs), or just the place itself. */
export function scopeOf(paths: PlacePath[], placeId: string, nested: boolean): Set<string> {
	return nested ? within(paths, placeId) : new Set([placeId]);
}

/** The rows a view shows, sorted by name. `nested` takes in what's kept in the place's spots. */
export function rowsFor(view: View, entries: BoardEntry[], paths: PlacePath[], nested = true): Row[] {
	const pathOf = new Map(paths.map((p) => [p.id, p]));
	const rows: Row[] = [];
	const scope = view.kind === "place" ? scopeOf(paths, view.placeId, nested) : null;
	const depth = view.kind === "place" ? (pathOf.get(view.placeId)?.depth ?? 0) : 0;

	for (const entry of entries) {
		const tile = entryTile(entry);
		const label = tile.label ?? tile.title;
		const base = [label, tile.title, typeof tile.subtitle === "string" ? tile.subtitle : "", tile.brandName ?? ""];
		const section = sectionOf(entry).label;

		if (view.kind === "unplaced") {
			if (entry.unsorted > 0)
				rows.push({
					key: entry.id,
					entry,
					label,
					title: tile.title,
					section,
					holdings: [],
					quantity: entry.unsorted,
					spots: [],
					haystack: base.join(" ").toLowerCase(),
				});
			continue;
		}

		const holdings = entry.holdings.filter((h) => h.state !== HoldingState.Out && scope!.has(h.placeId));
		if (holdings.length === 0) continue;
		const spots = [
			...new Set(
				holdings
					.map((h) => pathOf.get(h.placeId))
					.filter((p) => p && p.depth > depth)
					.map((p) =>
						p!.path
							.split(" › ")
							.slice(depth + 1)
							.join(" › "),
					),
			),
		];
		rows.push({
			key: entry.id,
			entry,
			label,
			title: tile.title,
			section,
			holdings,
			quantity: units(holdings),
			spots,
			haystack: [...base, ...spots].join(" ").toLowerCase(),
		});
	}
	return rows.sort((a, b) => a.title.localeCompare(b.title) || a.label.localeCompare(b.label));
}

/**
 * What's checked out, one row per lending (the same shirt out on two trips is two
 * lines), with who has it, when it's due and where it goes back to.
 */
export function outRows(entries: BoardEntry[], paths: PlacePath[]): OutRow[] {
	const pathOf = new Map(paths.map((p) => [p.id, p]));
	const today = startOfToday();
	const rows: OutRow[] = [];
	for (const entry of entries) {
		const tile = entryTile(entry);
		const label = tile.label ?? tile.title;
		const base = [label, tile.title, typeof tile.subtitle === "string" ? tile.subtitle : "", tile.brandName ?? ""];
		for (const h of entry.holdings) {
			if (h.state !== HoldingState.Out) continue;
			const due = h.dueAt ? new Date(h.dueAt) : null;
			rows.push({
				key: h.id,
				entry,
				label,
				title: tile.title,
				holding: h,
				quantity: h.quantity,
				outTo: h.outTo ?? "Out",
				due,
				overdue: !!due && due < today,
				daysLate: due && due < today ? Math.max(1, Math.ceil((today.getTime() - due.getTime()) / 86_400_000)) : 0,
				home: pathOf.get(h.placeId)?.path ?? null,
				haystack: [...base, h.outTo ?? ""].join(" ").toLowerCase(),
			});
		}
	}
	return rows.sort((a, b) => a.title.localeCompare(b.title) || a.label.localeCompare(b.label));
}

/** What's out by who has it, the soonest due (so the most overdue) first. */
export function groupOut(rows: OutRow[]): OutGroup[] {
	const by = new Map<string, OutRow[]>();
	for (const row of rows) by.set(row.outTo, [...(by.get(row.outTo) ?? []), row]);
	return [...by.entries()]
		.map(([outTo, list]) => {
			const dues = list.map((r) => r.due).filter((d): d is Date => !!d);
			const due = dues.length ? new Date(Math.min(...dues.map((d) => d.getTime()))) : null;
			return { key: outTo, label: outTo, rows: list, due, overdue: list.some((r) => r.overdue) };
		})
		.sort((a, b) => (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity) || a.label.localeCompare(b.label));
}

/** Rows by section, in the launcher's order. */
export function groupRows(rows: Row[]): Group[] {
	return DOMAIN_GROUPS.map((g) => ({ key: g.label, label: g.label, appId: g.appId, rows: rows.filter((r) => r.section === g.label) })).filter(
		(g) => g.rows.length > 0,
	);
}

export interface Counts {
	/** Units kept at each place, its spots included (out units count where they went, not here). */
	at: Map<string, { units: number }>;
	unplaced: number;
	total: number;
}

/** How much each place holds. Attached things count where their host is. */
export function countBoard(entries: BoardEntry[], paths: PlacePath[], attached: BoardEntry[] = []): Counts {
	const at = new Map(paths.map((p) => [p.id, { units: 0 }]));
	const chainOf = new Map(paths.map((p) => [p.id, p.chain]));
	let unplaced = 0;
	let total = 0;
	for (const part of attached) {
		total += part.total;
		const host = entries.find((e) => e.id === part.attachedToId);
		const where = host ? anchorOf(host.holdings) : null;
		if (!where || where.state === HoldingState.Out) continue;
		for (const id of chainOf.get(where.placeId) ?? []) at.get(id)!.units += part.total;
	}
	for (const entry of entries) {
		unplaced += entry.unsorted;
		total += entry.total;
		for (const h of entry.holdings) {
			if (h.state === HoldingState.Out) continue;
			for (const id of chainOf.get(h.placeId) ?? []) {
				at.get(id)!.units += h.quantity;
			}
		}
	}
	return { at, unplaced, total };
}

/**
 * One consumable size (or a towel) at a place, counted per unit: how many are in
 * use, how many stored behind them, and where in the place. A bottle's refills
 * fold into its row, since they only ever top that bottle up.
 */
export interface SupplyRow {
	key: string;
	product: BathroomProductWithVariants;
	variant: BathroomVariantWithStock;
	/** Size and kind, so three "Toleriane" rows tell apart: "Face Moisturizer · 100 mL". */
	detail: string;
	/** A consumable's open units; a towel's in-use ones. */
	inUse: number;
	/** Sealed consumables; clean towels. */
	stored: number;
	/** Consumables out on a trip; towels to wash. */
	away: number;
	/** The product's refills stored here (a bottle's row only). */
	refills: number;
	/** Where in the scope each kind sits, by exact place id. */
	inUseAt: string[];
	storedAt: { placeId: string; count: number }[];
	refillsAt: string[];
	/** Every place in the scope holding any of this size. */
	at: string[];
	/** The home whose spares these are, when the view is that home's separate stock ("Dorm › Bathroom"). */
	forHome: string | null;
	/** Spots inside the viewed place holding any of it ("Storage"). */
	spots: string[];
	haystack: string;
}

/**
 * The consumables and towels a place holds, its spots included, one row per size
 * (or, for a null place, the ones with no place yet).
 * `sizeName` formats a variant's size in the user's unit.
 */
export function suppliesFor(
	placeId: string | null,
	products: BathroomProductWithVariants[],
	paths: PlacePath[],
	sizeName: SizeName,
	nested = true,
): SupplyRow[] {
	// Null is what has no place yet, kept under UNPLACED.
	const scope = placeId ? scopeOf(paths, placeId, nested) : new Set([UNPLACED]);
	const depth = paths.find((p) => p.id === placeId)?.depth ?? 0;
	const spotOf = (id: string) => {
		const path = paths.find((p) => p.id === id);
		return path && path.depth > depth
			? path.path
					.split(" › ")
					.slice(depth + 1)
					.join(" › ")
			: null;
	};
	const rows: SupplyRow[] = [];
	for (const product of products) {
		if (product.nature === "Durable" || product.archivedAt) continue;
		const consumable = product.nature === "Consumable";
		const inScope = (v: BathroomVariantWithStock) => Object.entries(v.stock.byPlace).filter(([id]) => scope.has(id));
		const refillsHere = product.variants.filter((v) => v.isRefill).flatMap((v) => inScope(v).filter(([, s]) => s.inStock > 0));
		const stocked = product.variants.filter((v) => !v.isRefill && inScope(v).length > 0);
		// A supply with a home here always has its row there, "None left" included, in
		// the size it last had. One with homes shows nowhere else when it's out; one
		// without keeps a size that ran out here, unless another size took its place.
		const homeHere = product.homes.some((h) => scope.has(h.placeId));
		const sizes = product.variants.filter((v) => !v.isRefill);
		const lastSize = sizes.find((v) => v.stock.onHand > 0) ?? sizes.find((v) => v.stock.ranOutAt.length > 0) ?? sizes[0];
		const ranOut =
			!consumable || stocked.length
				? []
				: product.homes.length
					? homeHere && lastSize
						? [lastSize]
						: []
					: sizes.filter((v) => v.stock.ranOutAt.some((id) => scope.has(id)));
		// Spares kept at a home's separate stock: they're there for that home.
		const forHome = homeHere ? null : (product.homes.find((h) => h.stockPlaceId && scope.has(h.stockPlaceId))?.placeId ?? null);
		const bottles = [...stocked, ...ranOut];
		// Refills ride on the first bottle row; they get rows of their own only where no bottle is.
		const shown = bottles.length ? bottles : product.variants.filter((v) => v.isRefill && inScope(v).length > 0);

		shown.forEach((variant, i) => {
			const here = inScope(variant);
			const sum = (key: "inStock" | "open" | "inUse" | "onHand") => here.reduce((n, [, s]) => n + s[key], 0);
			const stored = sum("inStock");
			const refills = bottles.length && i === 0 ? refillsHere : [];
			const { label, volume } = sizeName(variant, product);
			const spots = [...new Set([...here, ...refills].map(([id]) => spotOf(id)).filter((s): s is string => !!s))];
			rows.push({
				key: variant.id,
				product,
				variant,
				detail: supplyDetail(product, label, volume),
				inUse: consumable ? sum("open") : sum("inUse"),
				stored,
				// A towel's dirty units aren't broken out by place; they're the rest of what's on hand.
				away: consumable ? sum("inUse") : sum("onHand") - stored - sum("inUse"),
				refills: refills.reduce((n, [, s]) => n + s.inStock, 0),
				inUseAt: here.filter(([, s]) => (consumable ? s.open : s.inUse) > 0).map(([id]) => id),
				storedAt: here.filter(([, s]) => s.inStock > 0).map(([id, s]) => ({ placeId: id, count: s.inStock })),
				refillsAt: refills.map(([id]) => id),
				at: here.map(([id]) => id),
				forHome: forHome ? (paths.find((p) => p.id === forHome)?.path ?? null) : null,
				spots,
				haystack: [product.name, product.line, product.scent, product.brandName, product.typeName, label, ...spots].filter(Boolean).join(" ").toLowerCase(),
			});
		});
	}
	return rows.sort((a, b) => supplyTitle(a.product).localeCompare(supplyTitle(b.product)) || a.detail.localeCompare(b.detail));
}

export type SizeName = (variant: BathroomVariantWithStock, product: BathroomProductWithVariants) => { label: string; volume: string | null };

/** What a supply row is called: its line ("Toleriane Double Repair"), else its name. */
export const supplyTitle = (product: Pick<BathroomProductWithVariants, "line" | "name">) => product.line || product.name;

/**
 * What tells same-titled supplies apart: the name under the line (or the type),
 * then the size. "Matte Face Moisturizer SPF 30 · 100 mL", "Refill pouch · 400 mL".
 */
export function supplyDetail(product: Pick<BathroomProductWithVariants, "line" | "name" | "typeName">, label: string, volume: string | null) {
	return [product.line ? product.name : product.typeName, label === "Standard" ? null : label, volume].filter(Boolean).join(" · ");
}

/** The top-level place a place sits in: Dorm, for Dorm › Bathroom. */
const topOf = (paths: PlacePath[], id: string) => paths.find((p) => p.id === id)?.topId ?? id;

/** One kind of a supply's units at the board's place: the ones in use, the stored ones… */
export interface SupplyPart {
	kind: "inUse" | "stored" | "toWash" | "refills";
	/** "In use", "Stored", "Clean", "To wash", "Refill pouches". */
	label: string;
	count: number;
	/** Where they sit, so a move takes them from each place in turn. */
	sources: { variantId: string; placeId: string; count: number }[];
	states: UnitState[];
	/**
	 * Whether a move takes them without asking. The one in use comes along only
	 * within its own top-level place (Dorm into Dorm › Bathroom: tidying up); to
	 * another place, a move is a restock, and it stays where it's used.
	 */
	byDefault: boolean;
}

/** A supply's units at the board's place, by kind, for moving them to `toPlaceId`. */
export function supplyParts(row: SupplyRow, toPlaceId: string, paths: PlacePath[]): SupplyPart[] {
	const towel = row.product.nature === "Launderable";
	const from = row.at.filter((id) => id !== toPlaceId);
	const stockAt = (id: string) => row.variant.stock.byPlace[id];
	const sourcesOf = (variantId: string, count: (id: string) => number) =>
		from.map((placeId) => ({ variantId, placeId, count: count(placeId) })).filter((s) => s.count > 0);
	const inUse = sourcesOf(row.variant.id, (id) => (towel ? stockAt(id)?.inUse : stockAt(id)?.open) ?? 0);
	const refillVariants = row.product.variants.filter((v) => v.isRefill && v.id !== row.variant.id);
	const refillWord = refillVariants[0]?.label?.trim() || "Refill";
	const parts: SupplyPart[] = [
		{
			kind: "inUse",
			label: "In use",
			states: [towel ? UnitState.InUse : UnitState.Open],
			sources: inUse,
			count: 0,
			byDefault: inUse.every((s) => s.placeId !== UNPLACED && topOf(paths, s.placeId) === topOf(paths, toPlaceId)),
		},
		{
			kind: "stored",
			label: towel ? "Clean" : row.variant.isRefill ? row.variant.label?.trim() || "Refill" : "Stored",
			states: [UnitState.InStock],
			sources: sourcesOf(row.variant.id, (id) => stockAt(id)?.inStock ?? 0),
			count: 0,
			byDefault: true,
		},
		{
			kind: "toWash",
			label: "To wash",
			states: [UnitState.Dirty],
			sources: towel ? sourcesOf(row.variant.id, (id) => (stockAt(id) ? stockAt(id).onHand - stockAt(id).inStock - stockAt(id).inUse : 0)) : [],
			count: 0,
			byDefault: true,
		},
		{
			kind: "refills",
			label: refillWord,
			states: [UnitState.InStock],
			sources: refillVariants
				.flatMap((v) =>
					row.refillsAt.filter((id) => id !== toPlaceId).map((placeId) => ({ variantId: v.id, placeId, count: v.stock.byPlace[placeId]?.inStock ?? 0 })),
				)
				.filter((s) => s.count > 0),
			count: 0,
			byDefault: true,
		},
	];
	return parts.map((p) => ({ ...p, count: p.sources.reduce((n, s) => n + s.count, 0) })).filter((p) => p.count > 0);
}

/** Whether a drop needs asking: more than one kind would move, or only some of one. */
export const supplyDropIsClear = (parts: SupplyPart[]) => parts.length <= 1 && parts.every((p) => p.byDefault);

export interface SupplyMove {
	variantId: string;
	fromPlaceId: string | null;
	count: number;
	states: UnitState[];
}

/** The moves that take `count` of a part, place by place. */
export function partMoves(part: SupplyPart, count = part.count): SupplyMove[] {
	const moves: SupplyMove[] = [];
	let left = count;
	for (const s of part.sources) {
		if (left <= 0) break;
		const n = Math.min(s.count, left, 999);
		moves.push({ variantId: s.variantId, fromPlaceId: s.placeId === UNPLACED ? null : s.placeId, count: n, states: part.states });
		left -= n;
	}
	return moves;
}

/** Moving everything selected: each holding goes whole, and not-placed units get placed. */
export function moveChanges(rows: Row[], toPlaceId: string, reason: string | null): TransitionInput[] {
	return rows.flatMap((row): TransitionInput[] =>
		row.holdings.length === 0
			? [{ action: "move", itemId: row.entry.id, holdingId: null, quantity: row.quantity, toPlaceId, reason }]
			: row.holdings
					.filter((h) => !(h.placeId === toPlaceId && h.state === HoldingState.Stored))
					.map((h) => ({ action: "move", itemId: row.entry.id, holdingId: h.id, quantity: h.quantity, toPlaceId, reason })),
	);
}

/**
 * A drag onto a place: everything comes along, and units that are out come back
 * to that place. Units already there stay put.
 */
export function dropChanges(rows: Row[], toPlaceId: string): TransitionInput[] {
	return rows.flatMap((row): TransitionInput[] =>
		row.holdings.length === 0
			? [{ action: "move", itemId: row.entry.id, holdingId: null, quantity: row.quantity, toPlaceId, reason: null }]
			: row.holdings.flatMap((h): TransitionInput[] => {
					if (h.state === "Out") return [{ action: "checkIn", itemId: row.entry.id, holdingId: h.id, quantity: h.quantity, toPlaceId }];
					if (h.placeId === toPlaceId) return [];
					return [{ action: "move", itemId: row.entry.id, holdingId: h.id, quantity: h.quantity, toPlaceId, reason: null }];
				}),
	);
}

export function checkOutChanges(rows: Row[], outTo: string, dueAt: Date | null, reason: string | null): TransitionInput[] {
	return rows.flatMap((row) =>
		row.holdings.map((h): TransitionInput => ({ action: "checkOut", itemId: row.entry.id, holdingId: h.id, quantity: h.quantity, outTo, dueAt, reason })),
	);
}

/** Checked-out units come back to the place they went out from. */
export function checkInChanges(rows: OutRow[]): TransitionInput[] {
	return rows.map(({ entry, holding: h }) => ({ action: "checkIn", itemId: entry.id, holdingId: h.id, quantity: h.quantity, toPlaceId: h.placeId }));
}

/** The supply's home in the same top-level place as `placeId`: where one goes into use. */
export function homeFor(product: Pick<BathroomProductWithVariants, "homes">, placeId: string, paths: PlacePath[]) {
	const top = topOf(paths, placeId);
	return product.homes.find((h) => topOf(paths, h.placeId) === top) ?? null;
}

type RestockPlace = Pick<Place, "id" | "parentId" | "restockFromId">;

/** Where a place restocks from, and which place set it: its own setting, else the nearest parent's. */
export function restockSource(placeId: string, places: readonly RestockPlace[] | undefined) {
	const byId = new Map(places?.map((p) => [p.id, p]));
	for (let at: string | null = placeId; at; at = byId.get(at)?.parentId ?? null) {
		const from = byId.get(at)?.restockFromId;
		if (from) return { from, setOn: at };
	}
	return null;
}

/** Where a place restocks from: its own setting, else the nearest parent's. */
export const restockOf = (placeId: string, places: readonly RestockPlace[] | undefined) => restockSource(placeId, places)?.from ?? null;
