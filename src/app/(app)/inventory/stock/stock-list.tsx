"use client";

import { CircleCheck, ListChecks, X } from "lucide-react";
import type { KeyboardEvent } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useId, useState } from "react";

import { HeaderActions, HeaderMeta } from "@/components/app-shell/header-slots";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useVolumeUnit } from "@/components/volume-unit";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { PlaceIcon } from "@/lib/place-icons";
import type { PlacePath } from "@/lib/place-paths";
import { usePlacePaths, usePlaces } from "@/lib/places";
import { Tile, TileBadge, useTileListClass } from "@/components/tile";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants } from "@/app/(app)/bathroom/_data/api";
import { ShelfEmpty, variantName } from "@/app/(app)/bathroom/_components/stock-ui";

import { AddInBathroom } from "../_components/add-in-bathroom";
import { BuyForm } from "../_components/buy-units";
import { supplyDetail } from "../board-model";
import { StockCount } from "./stock-count";
import { locationStock, type LocationStock, type StockEntry } from "./stock-model";

const EASE = [0.23, 1, 0.32, 1] as const;

/**
 * What to buy, location by location. Each location (Home, the Dorm) is a column
 * under its own icon: what to buy there first (out, or down to the last one),
 * each with its units drawn and Buy, then everything stocked as a dense shelf.
 * Rooms come from each supply's home and stay a caption. Buying one moves it
 * from To buy onto the shelf in place, so the change is seen, not read.
 */
export function StockList({ products }: { products: BathroomProductWithVariants[] }) {
	const paths = usePlacePaths() ?? [];
	const places = usePlaces();

	if (products.length === 0) return <ShelfEmpty nature="Consumable" title="No consumables yet" action={<AddInBathroom />} />;

	const locations = paths
		.filter((p) => p.depth === 0)
		.map((location) => locationStock(products, location, paths, places))
		.filter((l) => l.rooms.length > 0);
	if (locations.length === 0) return <p className="text-meta text-muted-foreground px-1">No supplies are kept anywhere yet.</p>;

	const out = locations.reduce((n, l) => n + l.counts.out, 0);
	const last = locations.reduce((n, l) => n + l.counts.last, 0);

	return (
		<>
			{(out > 0 || last > 0) && <HeaderMeta>{[out && `${out} out`, last && `${last} on the last one`].filter(Boolean).join(" · ")}</HeaderMeta>}
			<LocationSwitch locations={locations} paths={paths} />
		</>
	);
}

/**
 * The locations as tabs, each its icon, name and how many need buying there; the
 * chosen one's stock below, sliding in from the side it was picked toward.
 */
function LocationSwitch({ locations, paths }: { locations: LocationStock[]; paths: PlacePath[] }) {
	const params = useSearchParams();
	const reduce = useReducedMotion();
	// Picking is local and instant (the URL follows without a navigation), and the
	// panel renders a beat behind it, so the tab pill moves at once.
	const [picked, setPicked] = useState(params.get("at"));
	// Count mode, kept in the URL (?count=1) like the location; an unsaved count asks before it's dropped.
	const [counting, setCounting] = useState(params.get("count") === "1");
	const [countDirty, setCountDirty] = useState(false);
	const tab = locations.find((l) => l.location.id === picked) ?? locations[0];
	const shownId = useDeferredValue(tab.location.id);
	const chosen = locations.find((l) => l.location.id === shownId) ?? tab;
	const index = locations.indexOf(chosen);
	// Which way the pick moved, so the next location slides in from that side.
	const [shown, setShown] = useState({ index, direction: 0 });
	if (shown.index !== index) setShown({ index, direction: index > shown.index ? 1 : -1 });
	const direction = shown.index !== index ? (index > shown.index ? 1 : -1) : shown.direction;

	const discardCount = () => !countDirty || window.confirm(`Drop the unsaved count at ${chosen.location.name}?`);

	function choose(id: string) {
		if (id === tab.location.id || !discardCount()) return;
		setCountDirty(false);
		setPicked(id);
		const next = new URLSearchParams(window.location.search);
		next.set("at", id);
		window.history.replaceState(null, "", `?${next}`);
	}

	/** Into or out of Count mode; out asks first when the count isn't saved (`saved`: it just was). */
	function count(on: boolean, saved = false) {
		if (!on && !saved && !discardCount()) return;
		setCountDirty(false);
		setCounting(on);
		const next = new URLSearchParams(window.location.search);
		if (on) next.set("count", "1");
		else next.delete("count");
		window.history.replaceState(null, "", next.size ? `?${next}` : window.location.pathname);
	}

	return (
		<LayoutGroup>
			<HeaderActions>
				{counting ? (
					<Button type="button" variant="outline" onClick={() => count(false)}>
						<X /> Done counting
					</Button>
				) : (
					<Button type="button" variant="outline" onClick={() => count(true)}>
						<ListChecks /> Count
					</Button>
				)}
			</HeaderActions>
			<div role="tablist" aria-label="Location" className="-mx-1 mb-6 flex gap-1 overflow-x-auto px-1 py-1">
				{locations.map(({ location, counts }) => {
					const current = location.id === tab.location.id;
					const needs = counts.out + counts.last;
					return (
						<button
							key={location.id}
							type="button"
							role="tab"
							aria-selected={current}
							data-testid="stock-tab"
							onClick={() => choose(location.id)}
							className={cn(
								"relative flex shrink-0 items-center gap-2.5 rounded-full py-1.5 pr-4 pl-1.5 outline-none focus-visible:shadow-[var(--focus-ring)]",
								!current && "hover:bg-foreground/[0.04]",
							)}
						>
							{current && (
								<motion.span
									layoutId="stock-tab"
									transition={{ duration: reduce ? 0 : 0.45, ease: EASE }}
									className="bg-card absolute inset-0 rounded-full shadow-[0_1px_2px_rgb(0_0_0/0.06),0_4px_14px_-6px_rgb(0_0_0/0.18),0_0_0_0.5px_rgb(0_0_0/0.06)]"
								/>
							)}
							<span
								className={cn(
									"relative grid size-8 place-items-center rounded-full transition-colors duration-300 [&_svg]:size-4",
									current ? "bg-brand text-white" : "bg-brand/10 text-brand",
								)}
							>
								<PlaceIcon place={location} />
							</span>
							<span className={cn("text-label relative font-semibold transition-colors", current ? "text-foreground" : "text-muted-foreground")}>
								{location.name}
							</span>
							{needs > 0 && (
								<span
									className={cn(
										"relative rounded-full px-1.5 text-[11px] leading-[18px] font-semibold tabular-nums",
										counts.out ? "bg-destructive/12 text-destructive" : "bg-[oklch(0.94_0.06_80)] text-[oklch(0.48_0.12_60)]",
									)}
									aria-label={`${needs} to buy`}
								>
									{needs}
								</span>
							)}
						</button>
					);
				})}
			</div>
			{/* Only the arriving location animates, on transform and opacity alone, so the switch stays smooth. */}
			<motion.div
				key={chosen.location.id}
				role="tabpanel"
				aria-label={chosen.location.name}
				initial={{ opacity: 0, x: reduce ? 0 : direction * 18 }}
				animate={{ opacity: 1, x: 0 }}
				transition={{ duration: reduce ? 0 : 0.24, ease: EASE }}
				className="max-w-5xl pb-16 will-change-transform"
			>
				{counting ? (
					<StockCount stock={chosen} paths={paths} onDirtyChange={setCountDirty} onDone={() => count(false, true)} />
				) : (
					<LocationColumn stock={chosen} paths={paths} />
				)}
			</motion.div>
		</LayoutGroup>
	);
}

function LocationColumn({ stock, paths }: { stock: LocationStock; paths: PlacePath[] }) {
	const { location, rooms, counts } = stock;
	const entries = rooms.flatMap((r) => r.entries);
	// A line several of its products share ("Toleriane Double Repair") can't tell them apart on a tile.
	const lines = new Map<string, number>();
	for (const e of entries) if (e.product.line) lines.set(e.product.line, (lines.get(e.product.line) ?? 0) + 1);
	const name = (e: StockEntry) => (e.product.line && (lines.get(e.product.line) ?? 0) < 2 ? e.product.line : e.product.name);
	const shelf = (status: StockEntry["status"]) => entries.filter((e) => e.status === status);

	return (
		<section data-testid="stock-location" data-name={location.name} className="flex flex-col gap-6">
			<p className="text-meta text-muted-foreground px-1 tabular-nums">
				{counts.out > 0 && <span className="text-destructive font-medium">{counts.out} out</span>}
				{counts.out > 0 && counts.last > 0 && " · "}
				{counts.last > 0 && <span className="font-medium text-[oklch(0.5_0.13_60)]">{counts.last} on the last one</span>}
				{counts.out + counts.last === 0 && (
					<span className="inline-flex items-center gap-1.5">
						<CircleCheck className="size-4 text-[oklch(0.55_0.12_155)]" /> Everything's stocked
					</span>
				)}
				{counts.out + counts.last > 0 && ` · ${counts.stocked} stocked`}
			</p>
			<Shelf title="Out" tone="text-destructive" entries={shelf("out")} location={location} paths={paths} name={name} />
			<Shelf title="On the last one" tone="text-[oklch(0.5_0.13_60)]" entries={shelf("last")} location={location} paths={paths} name={name} />
			<Shelf title="Stocked" tone="text-muted-foreground" entries={shelf("stocked")} location={location} paths={paths} name={name} />
		</section>
	);
}

/** Its names, where it lives, and the Buy form with its defaults. */
function useEntry(entry: StockEntry, paths: PlacePath[]) {
	const volumeUnit = useVolumeUnit();
	const { product, bottle } = entry;
	const { label, volume } = variantName(bottle, product.sizeUnit ?? volumeUnit);
	const nameOf = (id: string | null) => paths.find((p) => p.id === id)?.name ?? "";
	// Bought ones wait where its spares do; with none in use at its home, one can start there.
	const room = entry.home?.placeId ?? entry.roomId;
	const bottleAt = Object.entries(bottle.stock.byPlace).find(([id, s]) => s.open > 0 && paths.find((p) => p.id === id)?.chain.includes(room))?.[0];
	return {
		detail: supplyDetail(product, label, volume),
		content: bathroomTileContent(product),
		nameOf,
		buy: (onDone: () => void) => (
			<BuyForm
				variant={bottle}
				sizes={product.variants}
				sizeName={(v) => [v.label?.trim() || "Standard", v.capacityMl && `${Math.round(v.capacityMl)} mL`].filter(Boolean).join(" · ")}
				name={product.line || product.name}
				placeId={entry.stockId ?? room}
				startAt={entry.inUse === 0 ? { id: room, name: nameOf(room) } : null}
				refillAt={bottleAt ? { id: bottleAt, name: nameOf(bottleAt) } : null}
				title={<DialogTitle>Buy</DialogTitle>}
				onDone={onDone}
			/>
		),
	};
}

/** One status's supplies, as the app's own tiles in the user's tile style. */
function Shelf({
	title,
	tone,
	entries,
	location,
	paths,
	name,
}: {
	title: string;
	tone: string;
	entries: StockEntry[];
	location: PlacePath;
	paths: PlacePath[];
	name: (entry: StockEntry) => string;
}) {
	const list = useTileListClass(true);
	if (entries.length === 0) return null;
	return (
		<div className="flex flex-col gap-2">
			<h3 className={cn("text-label px-1 font-semibold tabular-nums", tone)}>
				{title} <span className="text-muted-foreground font-normal">{entries.length}</span>
			</h3>
			<ul className={list} aria-label={`${title} at ${location.name}`}>
				{entries.map((entry) => (
					<StockTile key={entry.product.id} entry={entry} location={location} paths={paths} name={name(entry)} />
				))}
			</ul>
		</div>
	);
}

/**
 * A supply as a tile: its name, what it is, and its units drawn one mark each.
 * Tapping it buys more.
 */
function StockTile({ entry, location, paths, name }: { entry: StockEntry; location: PlacePath; paths: PlacePath[]; name: string }) {
	const [buying, setBuying] = useState(false);
	const { detail, content, nameOf, buy } = useEntry(entry, paths);
	const out = entry.status === "out";
	const units = unitsSaid(entry);
	const unitsId = useId();
	const where = [entry.roomId !== location.id && nameOf(entry.roomId), entry.stockId && `spares in ${nameOf(entry.stockId)}`].filter(Boolean).join(" · ");
	const open = () => setBuying(true);
	const onKeyDown = (e: KeyboardEvent) => {
		if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
		e.preventDefault();
		open();
	};

	return (
		<li data-testid="stock-line" data-status={entry.status} className="contents">
			<Tile
				role="button"
				tabIndex={0}
				aria-label={`Buy ${name}`}
				aria-describedby={unitsId}
				onClick={open}
				onKeyDown={onKeyDown}
				content={{
					...content,
					title: name,
					label: [content.label ?? content.title, detail, units, where].filter(Boolean).join(" · "),
					subtitle: out ? detail : <UnitMarks entry={entry} />,
				}}
				dimmed={out}
				badges={
					out ? (
						<TileBadge className="text-destructive">Out</TileBadge>
					) : entry.status === "last" ? (
						<TileBadge className="text-[oklch(0.5_0.13_60)]">Last</TileBadge>
					) : undefined
				}
				className="cursor-pointer outline-none focus-visible:shadow-[var(--focus-ring)] active:cursor-pointer"
			/>
			{/* The units in words, as the tile's description: the marks are drawn only. */}
			<span id={unitsId} className="sr-only">
				{unitsSaid(entry, ", ")}
			</span>
			<Dialog open={buying} onOpenChange={setBuying}>
				<DialogContent className="sm:max-w-xs">{buying && buy(() => setBuying(false))}</DialogContent>
			</Dialog>
		</li>
	);
}

type Mark = "use" | "spare" | "refill";
const MARKS_SHOWN = 8;

/**
 * The units themselves, one mark each: a filled bottle in use, an outlined one
 * spare, a pouch for a refill. Past eight, the rest is a count. A unit bought or
 * used up pops in or out, so the change is seen, not read.
 */
function UnitMarks({ entry }: { entry: StockEntry }) {
	const reduce = useReducedMotion();
	const marks: Mark[] = [...Array<Mark>(entry.inUse).fill("use"), ...Array<Mark>(entry.spare).fill("spare"), ...Array<Mark>(entry.refills).fill("refill")];
	const shown = marks.slice(0, MARKS_SHOWN);
	// Keyed by kind and place within it, so a new spare arrives at the end of the spares.
	const seen: Record<Mark, number> = { use: 0, spare: 0, refill: 0 };
	return (
		<span className="inline-flex h-4 items-center gap-[3px] align-middle" title={unitsSaid(entry)}>
			<AnimatePresence initial={false} mode="popLayout">
				{shown.map((kind) => (
					<motion.span
						key={`${kind}-${seen[kind]++}`}
						layout={!reduce}
						initial={{ opacity: 0, scale: reduce ? 1 : 0.4 }}
						animate={{ opacity: 1, scale: 1 }}
						exit={{ opacity: 0, scale: reduce ? 1 : 0.4 }}
						transition={{ duration: reduce ? 0 : 0.22, ease: EASE }}
						className={cn(
							"block shrink-0",
							kind === "use" && "bg-brand h-2.5 w-1.5 rounded-[2px]",
							kind === "spare" && "border-brand/70 h-2.5 w-1.5 rounded-[2px] border-[1.5px]",
							kind === "refill" && "border-brand/70 h-2 w-2 rounded-[3px] rounded-t-[1px] border-[1.5px] border-dashed",
						)}
					/>
				))}
			</AnimatePresence>
			{marks.length > shown.length && <span className="ml-0.5 tabular-nums">+{marks.length - shown.length}</span>}
			{entry.away > 0 && <span className={cn("tabular-nums", marks.length > 0 && "ml-1")}>{entry.away} away</span>}
		</span>
	);
}

/** "1 in use · 2 spare", "1 refill", "1 on a trip". */
function unitsSaid(entry: StockEntry, by = " · ") {
	return (
		[
			entry.inUse && `${entry.inUse} in use`,
			entry.spare && `${entry.spare} spare`,
			entry.refills && `${entry.refills} ${entry.refills === 1 ? "refill" : "refills"}`,
			entry.away && `${entry.away} on a trip`,
		]
			.filter(Boolean)
			.join(by) || "None left"
	);
}
