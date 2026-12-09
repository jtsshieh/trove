import type { Holding } from "@/generated/prisma/client";
import { HoldingState } from "@/generated/prisma/enums";
import type { TransitionInput } from "@/lib/domains/places/holding-schemas";
import type { BoardEntry } from "@/lib/places-board";
import type { BathroomProductWithVariants, BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import { UNPLACED } from "@/app/(app)/bathroom/_data/schemas";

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
	inUse: number;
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
					inUse: 0,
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
			inUse: units(holdings.filter((h) => h.state === HoldingState.InUse)),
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
	at: Map<string, { units: number; inUse: number }>;
	unplaced: number;
	total: number;
}

export function countBoard(entries: BoardEntry[], paths: PlacePath[]): Counts {
	const at = new Map(paths.map((p) => [p.id, { units: 0, inUse: 0 }]));
	const chainOf = new Map(paths.map((p) => [p.id, p.chain]));
	let unplaced = 0;
	let total = 0;
	for (const entry of entries) {
		unplaced += entry.unsorted;
		total += entry.total;
		for (const h of entry.holdings) {
			if (h.state === HoldingState.Out) continue;
			for (const id of chainOf.get(h.placeId) ?? []) {
				const c = at.get(id)!;
				c.units += h.quantity;
				if (h.state === HoldingState.InUse) c.inUse += h.quantity;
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
		if (product.nature === "Appliance" || product.archivedAt) continue;
		const consumable = product.nature === "Consumable";
		const inScope = (v: BathroomVariantWithStock) => Object.entries(v.stock.byPlace).filter(([id]) => scope.has(id));
		const refillsHere = product.variants.filter((v) => v.isRefill).flatMap((v) => inScope(v).filter(([, s]) => s.inStock > 0));
		const stocked = product.variants.filter((v) => !v.isRefill && inScope(v).length > 0);
		// A size that ran out here keeps its row ("None left"), unless another size of it took its place.
		const ranOut = consumable && !stocked.length ? product.variants.filter((v) => !v.isRefill && v.stock.ranOutAt.some((id) => scope.has(id))) : [];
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

/** Moving everything selected: each holding goes whole, and not-placed units get placed. */
export function moveChanges(rows: Row[], toPlaceId: string, toState: "Stored" | "InUse", reason: string | null): TransitionInput[] {
	return rows.flatMap((row): TransitionInput[] =>
		row.holdings.length === 0
			? [{ action: "move", itemId: row.entry.id, holdingId: null, quantity: row.quantity, toPlaceId, toState, reason }]
			: row.holdings
					.filter((h) => !(h.placeId === toPlaceId && h.state === toState))
					.map((h) => ({ action: "move", itemId: row.entry.id, holdingId: h.id, quantity: h.quantity, toPlaceId, toState, reason })),
	);
}

/**
 * A drag onto a place: everything comes along as it is. Stored stays stored, in use
 * stays in use, and units that are out come back to that place. Units already there
 * stay put.
 */
export function dropChanges(rows: Row[], toPlaceId: string): TransitionInput[] {
	return rows.flatMap((row): TransitionInput[] =>
		row.holdings.length === 0
			? [{ action: "move", itemId: row.entry.id, holdingId: null, quantity: row.quantity, toPlaceId, toState: "Stored", reason: null }]
			: row.holdings.flatMap((h): TransitionInput[] => {
					if (h.state === "Out") return [{ action: "checkIn", itemId: row.entry.id, holdingId: h.id, quantity: h.quantity, toPlaceId }];
					if (h.placeId === toPlaceId) return [];
					return [{ action: "move", itemId: row.entry.id, holdingId: h.id, quantity: h.quantity, toPlaceId, toState: h.state, reason: null }];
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
