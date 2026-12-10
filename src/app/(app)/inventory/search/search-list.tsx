"use client";

import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowUpRight, MapPin, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { Tile, TileBadge } from "@/components/tile";
import { buttonVariants } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { placePaths } from "@/lib/place-paths";
import { linksQueryOptions } from "@/lib/links";
import { boardQueryOptions } from "@/lib/places-board";

import { buildHits, matches, words, type Hit } from "../find-model";
import { ItemPlacesDialog } from "../item-places-dialog";

export function SearchContent() {
	return (
		<Suspense fallback={<Skeleton className="h-10 w-full max-w-xl rounded-xl" />}>
			<SearchList />
		</Suspense>
	);
}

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
