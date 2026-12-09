"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import type { BathroomProductWithVariants } from "@/app/(app)/bathroom/_data/api";
import { bathroomProductsQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { Tile, TileBadge, type TileContent } from "@/components/tile";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { placePaths, type PlacePath } from "@/lib/place-paths";
import { boardQueryOptions, type BoardEntry } from "@/lib/places-board";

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
	/** A supply's board place to open. */
	href: string | null;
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
	const { data: products } = useSuspenseQuery(bathroomProductsQueryOptions);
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

	const hits = useMemo(() => buildHits(board.entries, products, paths), [board.entries, products, paths]);
	const terms = words(needle);
	const found = terms.length ? hits.filter((h) => matches(h.haystack, terms)) : [];
	const unplaced = hits.filter((h) => h.unplaced).length;
	const openEntry = board.entries.find((e) => e.id === openId) ?? null;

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
	const tile = (
		<Tile
			variant="Rows"
			content={{ ...hit.tile, subtitle: hit.where.join(" · ") || "Nowhere" }}
			badges={
				<>
					{hit.unplaced && <TileBadge className="text-[oklch(0.5_0.13_60)]">Not placed</TileBadge>}
					<TileBadge tone="muted">{hit.section}</TileBadge>
				</>
			}
			className="cursor-pointer active:cursor-pointer"
		/>
	);
	if (hit.href)
		return (
			<Link href={hit.href as Route} className="block rounded-xl outline-none focus-visible:shadow-[var(--focus-ring)]">
				{tile}
			</Link>
		);
	return (
		<button type="button" onClick={onOpen} className="block w-full rounded-xl text-left outline-none focus-visible:shadow-[var(--focus-ring)]">
			{tile}
		</button>
	);
}

function buildHits(entries: BoardEntry[], products: BathroomProductWithVariants[], paths: PlacePath[]): Hit[] {
	const pathOf = (id: string) => paths.find((p) => p.id === id)?.path ?? "A deleted place";
	const hits: Hit[] = entries.map((entry) => {
		const tile = entryTile(entry);
		const section = sectionOf(entry).label;
		const where = entry.holdings.map((h) => {
			const at = h.state === "Out" ? `Out with ${h.outTo ?? "someone"}` : pathOf(h.placeId);
			return h.quantity > 1 ? `${at} ×${h.quantity}` : at;
		});
		const unplaced = entry.unsorted > 0;
		if (unplaced) where.push(entry.holdings.length ? `${entry.unsorted} not placed` : "Not placed");
		const record = entry.clothing ?? entry.electronic ?? entry.gear ?? entry.furniture ?? entry.luggage ?? entry.container ?? entry.document;
		return {
			key: entry.id,
			tile,
			section,
			where,
			unplaced,
			entry,
			href: null,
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
			href: first ? `/inventory?place=${first}` : "/inventory/stock",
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
