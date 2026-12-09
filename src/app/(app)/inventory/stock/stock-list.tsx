"use client";

import { CircleCheck, PackagePlus } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { HeaderMeta } from "@/components/app-shell/header-slots";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useVolumeUnit } from "@/components/volume-unit";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { PlaceIcon } from "@/lib/place-icons";
import type { PlacePath } from "@/lib/place-paths";
import { usePlacePaths, usePlaces } from "@/lib/places";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants } from "@/app/(app)/bathroom/_data/api";
import { ShelfEmpty, variantName } from "@/app/(app)/bathroom/_components/stock-ui";

import { AddInBathroom } from "../_components/add-in-bathroom";
import { BuyForm } from "../_components/buy-units";
import { supplyDetail } from "../board-model";
import { Thumb } from "../place-row";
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
	const router = useRouter();
	const pathname = usePathname();
	const params = useSearchParams();
	const reduce = useReducedMotion();
	const chosen = locations.find((l) => l.location.id === params.get("at")) ?? locations[0];
	const index = locations.indexOf(chosen);
	// Which way the pick moved, so the next location slides in from that side.
	const [shown, setShown] = useState({ index, direction: 0 });
	if (shown.index !== index) setShown({ index, direction: index > shown.index ? 1 : -1 });
	const direction = shown.index !== index ? (index > shown.index ? 1 : -1) : shown.direction;

	function choose(id: string) {
		const next = new URLSearchParams(params);
		next.set("at", id);
		router.replace(`${pathname}?${next}` as Route, { scroll: false });
	}

	return (
		<LayoutGroup>
			<div role="tablist" aria-label="Location" className="-mx-1 mb-6 flex gap-1 overflow-x-auto px-1 py-1">
				{locations.map(({ location, counts }) => {
					const current = location.id === chosen.location.id;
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
			<AnimatePresence mode="popLayout" initial={false} custom={direction}>
				<motion.div
					key={chosen.location.id}
					role="tabpanel"
					aria-label={chosen.location.name}
					custom={direction}
					variants={{
						enter: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * 28, filter: reduce ? "none" : "blur(4px)" }),
						center: { opacity: 1, x: 0, filter: "blur(0px)" },
						exit: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * -28, filter: reduce ? "none" : "blur(4px)" }),
					}}
					initial="enter"
					animate="center"
					exit="exit"
					transition={{ duration: reduce ? 0 : 0.32, ease: EASE }}
					className="max-w-5xl pb-16"
				>
					<LocationColumn stock={chosen} paths={paths} />
				</motion.div>
			</AnimatePresence>
		</LayoutGroup>
	);
}

function LocationColumn({ stock, paths }: { stock: LocationStock; paths: PlacePath[] }) {
	const { location, rooms, counts } = stock;
	const entries = rooms.flatMap((r) => r.entries);
	const out = entries.filter((e) => e.status === "out");
	const last = entries.filter((e) => e.status === "last");
	const stocked = entries.filter((e) => e.status === "stocked");
	// A line several of its products share ("Toleriane Double Repair") can't tell them apart on a tile.
	const lines = new Map<string, number>();
	for (const e of entries) if (e.product.line) lines.set(e.product.line, (lines.get(e.product.line) ?? 0) + 1);
	const tileName = (e: StockEntry) => (e.product.line && (lines.get(e.product.line) ?? 0) < 2 ? e.product.line : e.product.name);
	// One room: naming it on every line says nothing.
	const manyRooms = rooms.length > 1;

	return (
		<section data-testid="stock-location" data-name={location.name} className="flex flex-col gap-5">
			<p className="text-meta text-muted-foreground px-1 tabular-nums">
				{counts.out > 0 && <span className="text-destructive font-medium">{counts.out} out</span>}
				{counts.out > 0 && counts.last > 0 && " · "}
				{counts.last > 0 && <span className="font-medium text-[oklch(0.5_0.13_60)]">{counts.last} on the last one</span>}
				{counts.out + counts.last === 0 && "Everything's stocked"}
				{counts.out + counts.last > 0 && ` · ${counts.stocked} stocked`}
			</p>

			{out.length > 0 ? (
				<ul className="raised grid gap-x-2 rounded-2xl p-1 md:grid-cols-2 2xl:grid-cols-3" aria-label={`Out at ${location.name}`}>
					{out.map((entry) => (
						<OutRow key={entry.product.id} entry={entry} location={location} paths={paths} room={manyRooms ? entry.roomId : null} />
					))}
				</ul>
			) : (
				<p className="text-meta text-muted-foreground flex items-center gap-2 px-1">
					<CircleCheck className="size-4 text-[oklch(0.55_0.12_155)]" /> Nothing's out here
				</p>
			)}

			<Shelf title="On the last one" tone="text-[oklch(0.5_0.13_60)]" entries={last} location={location} paths={paths} name={tileName} />
			<Shelf title="Stocked" tone="text-muted-foreground" entries={stocked} location={location} paths={paths} name={tileName} />
		</section>
	);
}

/** Shared by both shapes of a supply: its names, and the Buy dialog with its defaults. */
function useEntry(entry: StockEntry, paths: PlacePath[]) {
	const volumeUnit = useVolumeUnit();
	const { product, bottle } = entry;
	const { label, volume } = variantName(bottle, product.sizeUnit ?? volumeUnit);
	const nameOf = (id: string | null) => paths.find((p) => p.id === id)?.name ?? "";
	// Bought ones wait where its spares do; with none in use at its home, one can start there.
	const room = entry.home?.placeId ?? entry.roomId;
	const bottleAt = Object.entries(bottle.stock.byPlace).find(([id, s]) => s.open > 0 && paths.find((p) => p.id === id)?.chain.includes(room))?.[0];
	return {
		title: product.line || product.name,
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

/** Moving between To buy and the shelf glides rather than jumps. */
function useMove(id: string) {
	const reduce = useReducedMotion();
	return {
		layoutId: id,
		layout: !reduce,
		transition: { layout: { duration: reduce ? 0 : 0.5, ease: EASE } },
	} as const;
}

/** A dense grid of supplies at one status, each a tile that buys more. */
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
	if (entries.length === 0) return null;
	return (
		<div className="flex flex-col gap-1.5">
			<h3 className={cn("text-meta px-1 font-medium tabular-nums", tone)}>
				{title} <span className="text-muted-foreground font-normal">{entries.length}</span>
			</h3>
			<ul className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-1.5" aria-label={`${title} at ${location.name}`}>
				{entries.map((entry) => (
					<ShelfTile key={entry.product.id} entry={entry} location={location} paths={paths} name={name(entry)} />
				))}
			</ul>
		</div>
	);
}

function OutRow({ entry, location, paths, room }: { entry: StockEntry; location: PlacePath; paths: PlacePath[]; room: string | null }) {
	const [buying, setBuying] = useState(false);
	const { title, detail, content, nameOf, buy } = useEntry(entry, paths);
	const roomPath = room ? paths.find((p) => p.id === room) : null;

	return (
		<motion.li
			{...useMove(`${location.id}:${entry.product.id}`)}
			data-testid="stock-line"
			data-status={entry.status}
			className="hover:bg-accent/50 flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors"
		>
			<Thumb content={content} className="opacity-60 grayscale" />
			<div className="flex min-w-0 flex-1 flex-col">
				<p className="text-label truncate font-semibold" title={content.label}>
					{title}
				</p>
				<p className="text-meta text-muted-foreground flex min-w-0 items-center gap-1">
					{roomPath && roomPath.id !== location.id && (
						<span className="inline-flex shrink-0 items-center gap-1 [&_svg]:size-3">
							<PlaceIcon place={roomPath} />
							{roomPath.name}
							<span aria-hidden>·</span>
						</span>
					)}
					<span className="truncate">{detail}</span>
				</p>
			</div>
			<span className="text-meta text-destructive shrink-0 font-medium">None left</span>
			<Button
				size="icon-sm"
				variant="default"
				aria-label={`Buy ${title}`}
				title={entry.stockId ? `Buy · into ${nameOf(entry.stockId)}` : "Buy"}
				onClick={() => setBuying(true)}
			>
				<PackagePlus />
			</Button>
			<Dialog open={buying} onOpenChange={setBuying}>
				<DialogContent className="sm:max-w-xs">{buying && buy(() => setBuying(false))}</DialogContent>
			</Dialog>
		</motion.li>
	);
}

/** A stocked supply on the shelf: its picture, name and units. Tapping it buys more. */
function ShelfTile({ entry, location, paths, name }: { entry: StockEntry; location: PlacePath; paths: PlacePath[]; name: string }) {
	const [buying, setBuying] = useState(false);
	const { title, content, nameOf, buy } = useEntry(entry, paths);
	const room = entry.roomId !== location.id ? ` · ${nameOf(entry.roomId)}` : "";
	const spares = entry.stockId ? ` · spares in ${nameOf(entry.stockId)}` : "";
	return (
		<motion.li {...useMove(`${location.id}:${entry.product.id}`)} data-testid="stock-line" data-status={entry.status}>
			<button
				type="button"
				onClick={() => setBuying(true)}
				aria-label={`Buy ${title}`}
				title={`${content.label}${room}${spares}`}
				className="raised group relative flex w-full flex-col items-center gap-1.5 rounded-xl px-1.5 pt-2 pb-1.5 text-center outline-none focus-visible:shadow-[var(--focus-ring)]"
			>
				<span
					aria-hidden
					className="bg-brand absolute top-1 right-1 grid size-5 scale-75 place-items-center rounded-full text-white opacity-0 transition-[opacity,scale] duration-200 ease-[var(--ease-out)] group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100 [&_svg]:size-3"
				>
					<PackagePlus />
				</span>
				<Thumb content={content} className="transition-transform duration-200 ease-[var(--ease-out)] group-hover:-translate-y-0.5" />
				<span className="text-meta line-clamp-2 min-h-[2lh] w-full leading-tight font-medium">{name}</span>
				<UnitMarks entry={entry} />
			</button>
			<Dialog open={buying} onOpenChange={setBuying}>
				<DialogContent className="sm:max-w-xs">{buying && buy(() => setBuying(false))}</DialogContent>
			</Dialog>
		</motion.li>
	);
}

/**
 * The units themselves, one mark each: a filled bottle in use, an outlined one
 * spare, a pouch for a refill. Past eight, the rest is a count.
 */
function UnitMarks({ entry }: { entry: StockEntry }) {
	const marks: ("use" | "spare" | "refill")[] = [
		...Array<"use">(entry.inUse).fill("use"),
		...Array<"spare">(entry.spare).fill("spare"),
		...Array<"refill">(entry.refills).fill("refill"),
	];
	const shown = marks.slice(0, 8);
	const said = [
		entry.inUse && `${entry.inUse} in use`,
		entry.spare && `${entry.spare} spare`,
		entry.refills && `${entry.refills} ${entry.refills === 1 ? "refill" : "refills"}`,
		entry.away && `${entry.away} on a trip`,
	]
		.filter(Boolean)
		.join(" · ");
	return (
		<span className="flex items-center gap-[3px]" title={said}>
			<span className="sr-only">{said}</span>
			{shown.map((kind, i) => (
				<span
					key={i}
					aria-hidden
					className={cn(
						"block",
						kind === "use" && "bg-brand h-2.5 w-1.5 rounded-[2px]",
						kind === "spare" && "border-brand/70 h-2.5 w-1.5 rounded-[2px] border-[1.5px]",
						kind === "refill" && "border-brand/70 h-2 w-2 rounded-[3px] rounded-t-[1px] border-[1.5px] border-dashed",
					)}
				/>
			))}
			{marks.length > shown.length && <span className="text-meta text-muted-foreground ml-0.5 tabular-nums">+{marks.length - shown.length}</span>}
			{entry.away > 0 && <span className="text-meta text-muted-foreground ml-1">{entry.away} away</span>}
		</span>
	);
}
