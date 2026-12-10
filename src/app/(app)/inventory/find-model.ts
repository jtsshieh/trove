import type { Route } from "next";

import type { SupplyProduct } from "@/app/(app)/bathroom/_data/api";
import type { TileContent } from "@/components/tile";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { UNPLACED } from "@/lib/domains/supplies/schemas";
import { type AppRecord, appItemHref } from "@/lib/item-href";
import { setMates, type Links } from "@/lib/links";
import type { PlacePath } from "@/lib/place-paths";
import type { BoardEntry } from "@/lib/places-board";
import { LINKED_ITEM_PARAM } from "@/lib/use-linked-item";

import { sectionOf } from "./board-model";
import { entryTile } from "./entry-tile";

/**
 * What Find searches: every durable item and supply, each with where it is in
 * words. Inventory › Find lists it; the search palette in every app's header
 * answers "where is it" from it too.
 */

/** One thing that can be found: a durable item or a supply, with where it is in words. */
export interface Hit {
	key: string;
	tile: TileContent;
	section: string;
	/** Each place it's at ("Dorm › Closet › Formal Wear"), out with someone, or not placed. */
	where: string[];
	unplaced: boolean;
	haystack: string;
	entry: BoardEntry | null;
	/** The Board on the place it's at, with it ringed; null when it's only out with someone. */
	board: Route | null;
	/** The item in its own app, its editor open. */
	app: { href: Route; app: string } | null;
	/** What else is in its set ("Goes with Charger, Case"). */
	set: string | null;
}

/** Every string field of a record, so a color or a size finds it too. */
const strings = (record: object | null | undefined) =>
	record ? Object.values(record).filter((v): v is string => typeof v === "string" && v.length < 200) : [];

/** Lowercase words, punctuation dropped ("Arc'teryx" → "arcteryx", "T-shirt" → "t shirt"). */
export const fold = (text: string) =>
	text
		.toLowerCase()
		.replace(/['’]/g, "")
		.replace(/[^\p{L}\p{N}]+/gu, " ");
export const words = (q: string) => fold(q).trim().split(" ").filter(Boolean);
/** Every word typed starts a word in it: "tie" finds a tie, not "Ambiance". */
export const matches = (haystack: string, terms: string[]) => terms.every((t) => haystack.includes(` ${t}`));
export const hay = (parts: string[]) => ` ${fold(parts.join(" "))}`;

/** The Board on one place, with one item (or supply) ringed in it. */
export const boardHref = (placeId: string, itemId: string) => `/inventory?${new URLSearchParams({ place: placeId, [LINKED_ITEM_PARAM]: itemId })}` as Route;

export function buildHits(entries: BoardEntry[], attached: BoardEntry[], products: SupplyProduct[], paths: PlacePath[], links: Links | undefined): Hit[] {
	const pathOf = (id: string) => paths.find((p) => p.id === id)?.path ?? "A deleted place";
	const placesOf = (entry: BoardEntry) => {
		const where = entry.holdings.map((h) => {
			const at = h.state === "Out" ? `Out with ${h.outTo ?? "someone"}` : pathOf(h.placeId);
			return h.quantity > 1 ? `${at} ×${h.quantity}` : at;
		});
		if (entry.unsorted > 0) where.push(entry.holdings.length ? `${entry.unsorted} not placed` : "Not placed");
		return where;
	};
	const titleOf = (entry: BoardEntry) => entryTile(entry).title;
	const setLine = (id: string) => {
		const mates = setMates(
			links?.items ?? [],
			links?.items.find((i) => i.id === id),
		);
		return mates.length ? `Goes with ${mates.map((m) => entryTile(m).title).join(", ")}` : null;
	};
	const hits: Hit[] = [...entries, ...attached].map((entry) => {
		const tile = entryTile(entry);
		const section = sectionOf(entry).label;
		// Attached, it's where its host is; a host names what's on it.
		const host = entry.attachedToId ? entries.find((e) => e.id === entry.attachedToId) : null;
		const where = entry.attachedToId ? [`On ${host ? titleOf(host) : "something"}`, ...(host ? placesOf(host) : [])] : placesOf(entry);
		const on = attached.filter((a) => a.attachedToId === entry.id);
		if (on.length) where.push(`with ${on.map(titleOf).join(", ")}`);
		// A consumable on it (a screen protector) is a unit of a supply, worn rather than attached.
		const worn = (links?.units ?? []).filter((u) => u.hostId === entry.id).flatMap((u) => links?.items.find((i) => i.id === u.itemId) ?? []);
		if (worn.length) where.push(`${worn.map((i) => entryTile(i).title).join(", ")} on`);
		const unplaced = !entry.attachedToId && entry.unsorted > 0;
		const record = entry.clothing ?? entry.electronic ?? entry.gear ?? entry.furniture ?? entry.luggage ?? entry.container ?? entry.document;
		const anchor = host ?? entry;
		const placedAt = anchor.holdings.find((h) => h.state !== "Out")?.placeId ?? (anchor.unsorted > 0 ? "unplaced" : null);
		const set = setLine(entry.id);
		return {
			key: entry.id,
			tile,
			section,
			where,
			unplaced,
			entry,
			board: placedAt ? boardHref(placedAt, anchor.id) : null,
			app: appItemHref(entry),
			set,
			haystack: hay([
				tile.label ?? "",
				tile.title,
				typeof tile.subtitle === "string" ? tile.subtitle : "",
				tile.brandName ?? "",
				section,
				...strings(record),
				...where,
			]),
		};
	});
	for (const product of products) {
		const tile = bathroomTileContent(product);
		const at = new Map<string, number>();
		for (const variant of product.variants)
			for (const [placeId, s] of Object.entries(variant.stock.byPlace)) at.set(placeId, (at.get(placeId) ?? 0) + s.open + s.inStock);
		const placed = [...at].filter(([id, n]) => id !== UNPLACED && n > 0);
		const where = placed.map(([id, n]) => (n > 1 ? `${pathOf(id)} ×${n}` : pathOf(id)));
		const first = placed[0]?.[0];
		hits.push({
			key: `supply:${product.id}`,
			tile,
			section: "Supplies",
			where: where.length ? where : ["None left"],
			unplaced: false,
			entry: null,
			board: first ? boardHref(first, product.id) : null,
			app: appItemHref(supplyRecord(product)),
			set: setLine(product.itemId),
			haystack: hay([
				tile.label ?? "",
				tile.title,
				typeof tile.subtitle === "string" ? tile.subtitle : "",
				tile.brandName ?? "",
				"supplies",
				...strings(product),
				...where,
			]),
		});
	}
	return hits.sort((a, b) => a.tile.title.localeCompare(b.tile.title));
}

/** A supply's record in its own app, for the link that opens it there. */
function supplyRecord(product: SupplyProduct): AppRecord {
	const ref = { id: product.id };
	switch (product.app) {
		case "home":
			return { furniture: { ...ref, kind: product.kind } };
		case "gear":
			return { gear: { ...ref, kind: product.kind } };
		case "electronics":
			return { electronic: { ...ref, kind: product.kind } };
		default:
			return { bathroomProduct: ref };
	}
}
