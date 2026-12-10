"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Camera, MapPin, Receipt, Search } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";

import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { buildHits, hay, matches, words, type Hit } from "@/app/(app)/inventory/find-model";
import { ordersQueryOptions } from "@/app/(app)/orders/_data/queries";
import { tripsQueryOptions } from "@/app/(app)/trips/[tripId]/_data/queries";
import { CaptureDialog, hasReceiptDraft } from "@/components/capture/capture-dialog";
import { Button } from "@/components/ui/button";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { imageSrc } from "@/lib/images";
import { linksQueryOptions } from "@/lib/links";
import { orderHref } from "@/lib/orders";
import { placePaths } from "@/lib/place-paths";
import { boardQueryOptions } from "@/lib/places-board";

const ITEM_LIMIT = 8;
const OTHER_LIMIT = 4;

/** Typing into a field, so "/" is a character there, not a shortcut. */
const typing = (target: EventTarget | null) =>
	target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/**
 * Search everything from any app's header: ⌘K, or "/" when not typing. Items
 * answer "where is it" ("EDC · with ESR Case, Screen Protector on"), from the
 * same model as Inventory › Find; places, trips and orders open where they live.
 * Empty, it offers "Add from photo".
 */
export function SearchPalette() {
	const [open, setOpen] = useState(false);
	const [capture, setCapture] = useState(false);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				setOpen((o) => !o);
			} else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target)) {
				e.preventDefault();
				setOpen(true);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	return (
		<>
			<Button
				variant="ghost"
				size="sm"
				onClick={() => setOpen(true)}
				aria-label="Search everything"
				data-testid="search-palette-trigger"
				className="text-muted-foreground"
			>
				<Search />
				<span className="max-sm:hidden">Search</span>
				<kbd className="border-border text-muted-foreground rounded border px-1 font-sans text-[11px] leading-4 max-sm:hidden">⌘K</kbd>
			</Button>
			<CommandDialog
				open={open}
				onOpenChange={setOpen}
				title="Search everything"
				description="Find an item, a place, a trip or an order."
				className="sm:max-w-xl"
			>
				{open && (
					<Palette
						close={() => setOpen(false)}
						capture={() => {
							setOpen(false);
							setCapture(true);
						}}
					/>
				)}
			</CommandDialog>
			<CaptureDialog open={capture} onOpenChange={setCapture} />
		</>
	);
}

function Palette({ close, capture }: { close: () => void; capture: () => void }) {
	const router = useRouter();
	const [query, setQuery] = useState("");
	const needle = useDeferredValue(query);
	const terms = words(needle);

	const { data: board } = useQuery(boardQueryOptions);
	const { data: products } = useQuery(suppliesQueryOptions);
	const { data: links } = useQuery(linksQueryOptions);
	const { data: trips } = useQuery(tripsQueryOptions);
	const { data: orders } = useQuery(ordersQueryOptions);

	const paths = useMemo(() => (board ? placePaths(board.places) : []), [board]);
	const hits = useMemo(() => (board ? buildHits(board.entries, board.attached, products ?? [], paths, links) : []), [board, products, paths, links]);
	// What's named for the words comes before what only sits on or in it ("iPad" before its case).
	const named = (h: Hit) => (matches(hay([h.tile.label ?? "", h.tile.title]), terms) ? 0 : 1);
	const found = terms.length
		? hits
				.filter((h) => matches(h.haystack, terms))
				.sort((a, b) => named(a) - named(b))
				.slice(0, ITEM_LIMIT)
		: [];
	const places = terms.length ? paths.filter((p) => matches(hay([p.path]), terms)).slice(0, OTHER_LIMIT) : [];
	const tripHits = terms.length ? (trips ?? []).filter((t) => matches(hay([t.name]), terms)).slice(0, OTHER_LIMIT) : [];
	const orderHits = terms.length
		? (orders ?? []).filter((o) => matches(hay([o.retailer, o.orderNumber ?? "", ...o.lines.map(lineName)]), terms)).slice(0, OTHER_LIMIT)
		: [];
	const loading = !board;
	// The highlight starts on the first result each time the results change, so Enter
	// opens the best match even when the list arrived after the typing.
	const first =
		found[0]?.key ??
		(places[0] && `place:${places[0].id}`) ??
		(tripHits[0] && `trip:${tripHits[0].id}`) ??
		(orderHits[0] && `order:${orderHits[0].key}`) ??
		(terms.length ? "" : "capture");
	const [picked, setPicked] = useState<{ first: string; value: string } | null>(null);
	const selected = picked?.first === first ? picked.value : first;

	const go = (href: Route) => {
		close();
		router.push(href);
	};

	return (
		<Command shouldFilter={false} label="Search everything" value={selected} onValueChange={(value) => setPicked({ first, value })}>
			<CommandInput value={query} onValueChange={setQuery} placeholder="Find an item, place, trip or order…" aria-label="Search everything" />
			<CommandList className="max-h-[min(28rem,65svh)]" data-testid="search-palette">
				{terms.length > 0 && <CommandEmpty>{loading ? "Looking…" : `Nothing matches “${needle.trim()}”.`}</CommandEmpty>}
				{terms.length === 0 && (
					<CommandGroup heading="Add">
						<CommandItem value="capture" onSelect={capture} data-testid="palette-capture">
							<Camera className="text-muted-foreground" />
							<span>{hasReceiptDraft() ? "Back to the receipt" : "Add from photo"}</span>
							<span className="text-muted-foreground ml-auto text-xs max-sm:hidden">A thing or a receipt</span>
						</CommandItem>
					</CommandGroup>
				)}
				{found.length > 0 && (
					<CommandGroup heading="Items">
						{found.map((hit) => (
							<CommandItem key={hit.key} value={hit.key} onSelect={() => go(hitHref(hit))} data-testid="palette-item" className="py-1.5">
								<Thumb imageKey={hit.tile.imageKey} />
								<span className="flex min-w-0 flex-col">
									<span className="truncate">{hit.tile.label ?? hit.tile.title}</span>
									<span className="text-muted-foreground truncate text-xs" data-testid="palette-where">
										{whereLine(hit)}
									</span>
								</span>
								<span className="text-muted-foreground ml-auto shrink-0 pl-2 text-xs max-sm:hidden">{hit.app?.app ?? hit.section}</span>
							</CommandItem>
						))}
					</CommandGroup>
				)}
				{places.length > 0 && (
					<CommandGroup heading="Places">
						{places.map((p) => (
							<CommandItem
								key={p.id}
								value={`place:${p.id}`}
								onSelect={() => go(`/inventory?${new URLSearchParams({ place: p.topId })}` as Route)}
								data-testid="palette-place"
							>
								<MapPin className="text-muted-foreground" />
								<span className="truncate">{p.path}</span>
							</CommandItem>
						))}
					</CommandGroup>
				)}
				{tripHits.length > 0 && (
					<CommandGroup heading="Trips">
						{tripHits.map((t) => (
							<CommandItem key={t.id} value={`trip:${t.id}`} onSelect={() => go(`/trips/${t.id}` as Route)} data-testid="palette-trip">
								<CalendarDays className="text-muted-foreground" />
								<span className="truncate">{t.name}</span>
								<span className="text-muted-foreground ml-auto shrink-0 text-xs">{dateRange(t.start, t.end)}</span>
							</CommandItem>
						))}
					</CommandGroup>
				)}
				{orderHits.length > 0 && (
					<CommandGroup heading="Orders">
						{orderHits.map((o) => (
							<CommandItem key={o.key} value={`order:${o.key}`} onSelect={() => go(orderHref(o.key))} data-testid="palette-order">
								<Receipt className="text-muted-foreground" />
								<span className="truncate">
									{o.retailer}
									{o.orderNumber && <span className="text-muted-foreground"> #{o.orderNumber}</span>}
								</span>
								<span className="text-muted-foreground ml-auto shrink-0 text-xs">
									{o.lines.length} {o.lines.length === 1 ? "line" : "lines"}
									{o.date && ` · ${new Date(o.date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`}
								</span>
							</CommandItem>
						))}
					</CommandGroup>
				)}
			</CommandList>
		</Command>
	);
}

/** "EDC · with ESR Case, Screen Protector on": where it is, in words. */
function whereLine(hit: Hit) {
	return [hit.where.join(" · ") || "Nowhere", hit.set].filter(Boolean).join(" · ");
}

/** An item opens in its own app; a supply with none, on the Board; else Find. */
function hitHref(hit: Hit): Route {
	return hit.app?.href ?? hit.board ?? (`/inventory/search?${new URLSearchParams({ q: hit.tile.title })}` as Route);
}

function lineName(line: { item: unknown }) {
	const item = line.item as { name?: string; brand?: { name?: string } | null } | null;
	return [item?.brand?.name ?? "", item?.name ?? ""].join(" ");
}

function dateRange(start: Date, end: Date) {
	const fmt = (d: Date) => new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
	return `${fmt(start)} – ${fmt(end)}`;
}

function Thumb({ imageKey }: { imageKey?: string | null }) {
	return (
		<span className="bg-muted flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md">
			{imageKey ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={imageSrc(imageKey)} alt="" className="size-full object-cover" loading="lazy" />
			) : (
				<Search className="text-muted-foreground size-3.5 opacity-50" />
			)}
		</span>
	);
}
