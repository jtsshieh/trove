"use client";

import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowUpRight, MapPin, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { SupplyProduct } from "@/app/(app)/bathroom/_data/api";
import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { Tile, TileBadge, type TileContent } from "@/components/tile";
import { buttonVariants } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { type AppRecord, appItemHref } from "@/lib/item-href";
import { cn } from "@/lib/utils";
import { placePaths, type PlacePath } from "@/lib/place-paths";
import { linksQueryOptions, setMates, type Links } from "@/lib/links";
import { boardQueryOptions, type BoardEntry } from "@/lib/places-board";
import { LINKED_ITEM_PARAM } from "@/lib/use-linked-item";

import { UNPLACED } from "@/lib/domains/supplies/schemas";

import { sectionOf } from "../board-model";
import { entryTile } from "../entry-tile";
import { ItemPlacesDialog } from "../item-places-dialog";

export function SearchContent() {
	return (
		<Suspense fallback={<Skeleton className="h-10 w-full max-w-xl rounded-xl" />}>
			<SearchList />
		</Suspense>
	);
}

/** One thing that can be found: a durable item or a supply, with where it is in words. */
interface Hit {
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
const fold = (text: string) =>
	text
		.toLowerCase()
		.replace(/['’]/g, "")
		.replace(/[^\p{L}\p{N}]+/gu, " ");
const words = (q: string) => fold(q).trim().split(" ").filter(Boolean);
/** Every word typed starts a word in it: "tie" finds a tie, not "Ambiance". */
const matches = (haystack: string, terms: string[]) => terms.every((t) => haystack.includes(` ${t}`));
const hay = (parts: string[]) => ` ${fold(parts.join(" "))}`;

/**
 * Find anything in the inventory, wherever it is: a durable item by its name,
 * brand, color or type, or a supply, each with where it lives. Opening an item
 * shows its places, to move it or put it somewhere when it's nowhere yet.
 */
function SearchList() {
	const { data: board } = useSuspenseQuery(boardQueryOptions);
	const { data: products } = useSuspenseQuery(suppliesQueryOptions);
	const router = useRouter();
	const pathname = usePathname();
	const params = useSearchParams();
	const [query, setQuery] = useState(params.get("q") ?? "");
	const needle = useDeferredValue(query);
	const [openId, setOpenId] = useState<string | null>(null);
	const [dialogOpen, setDialogOpen] = useState(false);
	const paths = useMemo(() => placePaths(board.places), [board.places]);
	// The tab is for typing into: the field is ready when it opens.
	const field = useRef<HTMLInputElement>(null);
	useEffect(() => field.current?.focus(), []);

	const { data: links } = useQuery(linksQueryOptions);
	const hits = useMemo(() => buildHits(board.entries, board.attached, products, paths, links), [board.entries, board.attached, products, paths, links]);
	const terms = words(needle);
	const found = terms.length ? hits.filter((h) => matches(h.haystack, terms)) : [];
	const unplaced = hits.filter((h) => h.unplaced).length;
	const openEntry = [...board.entries, ...board.attached].find((e) => e.id === openId) ?? null;

	const type = (next: string) => {
		setQuery(next);
		const url = new URLSearchParams(params);
		if (next) url.set("q", next);
		else url.delete("q");
		router.replace(`${pathname}${url.size ? `?${url}` : ""}` as Route, { scroll: false });
	};

	return (
		<div className="flex w-full max-w-3xl flex-col gap-5 pb-16">
			{terms.length > 0 && <HeaderMeta>{`${found.length} found`}</HeaderMeta>}
			<InputGroup className="h-11 rounded-xl">
				<InputGroupAddon>
					<Search />
				</InputGroupAddon>
				<InputGroupInput
					type="search"
					ref={field}
					aria-label="Find in inventory"
					placeholder="Find anything: a name, brand, color, place…"
					value={query}
					onChange={(e) => type(e.target.value)}
				/>
			</InputGroup>

			{terms.length === 0 ? (
				<p className="text-meta text-muted-foreground px-1">
					{hits.length} things across every place.
					{unplaced > 0 && (
						<>
							{" "}
							<button type="button" onClick={() => type("not placed")} className="text-foreground underline-offset-2 hover:underline">
								{unplaced} aren&apos;t placed yet
							</button>
							.
						</>
					)}
				</p>
			) : found.length === 0 ? (
				<p className="text-meta text-muted-foreground px-1">Nothing matches &ldquo;{needle.trim()}&rdquo;.</p>
			) : (
				<ul className="flex flex-col gap-1.5" aria-label="Results">
					{found.slice(0, 200).map((hit) => (
						<li key={hit.key} data-testid="search-hit">
							<HitTile
								hit={hit}
								onOpen={() => {
									if (!hit.entry) return;
									setOpenId(hit.entry.id);
									setDialogOpen(true);
								}}
							/>
						</li>
					))}
				</ul>
			)}
			<ItemPlacesDialog entry={openEntry} places={board.places} open={dialogOpen} onOpenChange={setDialogOpen} />
		</div>
	);
}

function HitTile({ hit, onOpen }: { hit: Hit; onOpen: () => void }) {
	const router = useRouter();
	const name = hit.tile.label ?? hit.tile.title;
	// A durable item opens its places; a supply has none of its own, so it opens on the Board, else Stock.
	const open = () => (hit.entry ? onOpen() : router.push(hit.board ?? ("/inventory/stock" as Route)));
	// The whole tile opens it, through a button under it (the tile lets the pointer through,
	// all but its jump links), so the links stay links of their own, not part of a button.
	return (
		<div className="group/tile relative">
			<button
				type="button"
				onClick={open}
				aria-label={hit.entry ? `Places for ${name}` : `${name} on the Board`}
				className="absolute inset-0 cursor-pointer rounded-xl outline-none"
			/>
			<Tile
				variant="Rows"
				content={{
					...hit.tile,
					subtitle: (
						<>
							{hit.where.join(" · ") || "Nowhere"}
							{hit.set && (
								<span className="text-brand-ink block truncate" data-testid="search-set">
									{hit.set}
								</span>
							)}
						</>
					),
				}}
				badges={
					<>
						{hit.set && <TileBadge tone="muted">Set</TileBadge>}
						{hit.unplaced && <TileBadge className="text-[oklch(0.5_0.13_60)]">Not placed</TileBadge>}
						<TileBadge tone="muted">{hit.section}</TileBadge>
					</>
				}
				actions={
					<>
						{hit.board && <JumpLink href={hit.board} icon={<MapPin />} label="Board" title={`Show ${name} on the Board`} />}
						{hit.app && <JumpLink href={hit.app.href} icon={<ArrowUpRight />} label={hit.app.app} title={`Open ${name} in ${hit.app.app}`} />}
					</>
				}
				className="hover-hover:group-hover/tile:shadow-[var(--shadow-raised-hover)] pointer-events-none group-has-[>button:active]/tile:scale-[0.99] group-has-[>button:focus-visible]/tile:shadow-[var(--shadow-raised),var(--focus-ring)]"
			/>
		</div>
	);
}

/** A small link out of a result: to the Board, or to the item's own app. */
function JumpLink({ href, icon, label, title }: { href: Route; icon: ReactNode; label: string; title: string }) {
	return (
		<Link
			href={href}
			aria-label={title}
			title={title}
			className={cn(buttonVariants({ size: "sm", variant: "ghost" }), "text-muted-foreground hover:text-foreground pointer-events-auto")}
		>
			{icon}
			<span className="max-sm:hidden">{label}</span>
		</Link>
	);
}

/** The Board on one place, with one item (or supply) ringed in it. */
const boardHref = (placeId: string, itemId: string) => `/inventory?${new URLSearchParams({ place: placeId, [LINKED_ITEM_PARAM]: itemId })}` as Route;

function buildHits(entries: BoardEntry[], attached: BoardEntry[], products: SupplyProduct[], paths: PlacePath[], links: Links | undefined): Hit[] {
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
