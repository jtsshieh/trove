"use client";

import { CoatHanger } from "@phosphor-icons/react";
import { format } from "date-fns";
import { ArrowLeft, Check, Layers, LifeBuoy, Search, Shirt } from "lucide-react";
import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";

import { FilterChips } from "@/components/filter-chips";
import { PlaceBadge } from "@/components/places/place-filter";
import { Tile, TileList, type TileContent } from "@/components/tile";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { OutfitWithItems } from "@/app/(app)/closet/outfits/_data/fetchers";
import { ProvisionSection } from "@/generated/prisma/enums";
import { clothingTileContent } from "@/lib/clothing-tile";
import { sortByRank } from "@/lib/dnd/lexorank";
import { generateClothingName } from "@/lib/generate-clothing-name";
import { cn } from "@/lib/utils";

import { useAddPieces, type AddTarget } from "./add-pieces";
import { firstPieceImageKey, type ClothingWithImages } from "@/lib/item-images";

type ClosetClothing = ClothingWithImages & { type: { name: string; category: string }; brand?: { logoKey: string | null } | null };

const ALL = "__all";
const OUTFITS = "__outfits";
const EVERY_DAY = "universal";
const BACKUP = "backup";

/**
 * The closet on a phone, where dragging onto a day doesn't work well: a full-screen
 * picker in two steps. First choose pieces (and outfit templates), then choose the
 * days, or the Every day / Backup lanes, to add them to.
 */
export function ClosetSheet({
	open,
	onOpenChange,
	days,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	days: { day: Date; key: string; count: number }[];
}) {
	const ctx = useAddPieces();
	const [step, setStep] = useState<"pieces" | "days">("pieces");
	const [pieces, setPieces] = useState<Set<string>>(new Set());
	const [outfitIds, setOutfitIds] = useState<Set<string>>(new Set());
	const [targets, setTargets] = useState<Set<string>>(new Set());
	const [pending, setPending] = useState(false);

	function reset() {
		setStep("pieces");
		setPieces(new Set());
		setOutfitIds(new Set());
		setTargets(new Set());
	}

	function close(next: boolean) {
		onOpenChange(next);
		if (!next) reset();
	}

	if (!ctx) return null;
	const chosen = pieces.size + outfitIds.size;
	// Outfits only land on days, so the lanes are off when one is chosen.
	const lanesAllowed = outfitIds.size === 0;

	async function add() {
		if (!ctx) return;
		const list: AddTarget[] = [];
		for (const t of targets) {
			if (t === EVERY_DAY) list.push({ section: ProvisionSection.Universal });
			else if (t === BACKUP) list.push({ section: ProvisionSection.Backup });
			else {
				const day = days.find((d) => d.key === t)?.day;
				if (day) list.push({ section: ProvisionSection.Day, day });
			}
		}
		setPending(true);
		try {
			await ctx.add(list, [...pieces], [...outfitIds]);
			close(false);
		} finally {
			setPending(false);
		}
	}

	return (
		<Dialog open={open} onOpenChange={close}>
			<DialogContent
				data-testid="closet-sheet"
				showCloseButton={false}
				initialFocus={false}
				className="bg-background top-0 left-0 flex h-dvh max-h-none w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-none"
			>
				<header className="flex items-center gap-2 border-b px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
					{step === "days" ? (
						<Button variant="ghost" size="icon-sm" onClick={() => setStep("pieces")} aria-label="Back to pieces">
							<ArrowLeft />
						</Button>
					) : (
						<Shirt className="text-brand ml-1 size-4" />
					)}
					<div className="min-w-0 flex-1">
						<DialogTitle className="text-heading">{step === "pieces" ? "Choose pieces" : "Choose days"}</DialogTitle>
						<DialogDescription className="text-meta text-muted-foreground">
							{step === "pieces" ? "Step 1 of 2" : `Step 2 of 2 · ${chosen} ${chosen === 1 ? "item" : "items"}`}
						</DialogDescription>
					</div>
					<Button variant="ghost" size="sm" onClick={() => close(false)}>
						Cancel
					</Button>
				</header>

				{step === "pieces" ? (
					<PiecesStep closet={ctx.closet} outfits={ctx.outfits} pieces={pieces} setPieces={setPieces} outfitIds={outfitIds} setOutfitIds={setOutfitIds} />
				) : (
					<DaysStep days={days} targets={targets} setTargets={setTargets} lanesAllowed={lanesAllowed} />
				)}

				<footer className="flex items-center justify-between gap-3 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
					<span className="text-meta text-muted-foreground">
						{step === "pieces" ? `${chosen} selected` : `${targets.size} ${targets.size === 1 ? "place" : "places"}`}
					</span>
					{step === "pieces" ? (
						<Button variant="brand" disabled={chosen === 0} onClick={() => setStep("days")}>
							Next: choose days
						</Button>
					) : (
						<Button variant="brand" disabled={targets.size === 0} loading={pending} onClick={add}>
							Add {chosen} to {targets.size} {targets.size === 1 ? "place" : "places"}
						</Button>
					)}
				</footer>
			</DialogContent>
		</Dialog>
	);
}

function PiecesStep({
	closet,
	outfits,
	pieces,
	setPieces,
	outfitIds,
	setOutfitIds,
}: {
	closet: ClosetClothing[];
	outfits: OutfitWithItems[];
	pieces: Set<string>;
	setPieces: (next: Set<string>) => void;
	outfitIds: Set<string>;
	setOutfitIds: (next: Set<string>) => void;
}) {
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState(ALL);

	const matching = useMemo(() => {
		const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
		if (words.length === 0) return closet;
		return closet.filter((item) => {
			const haystack = generateClothingName(item).toLowerCase();
			return words.every((w) => haystack.includes(w));
		});
	}, [closet, query]);

	const matchingOutfits = useMemo(() => {
		const q = query.trim().toLowerCase();
		return q ? outfits.filter((o) => o.name.toLowerCase().includes(q)) : outfits;
	}, [outfits, query]);

	const chips = useMemo(() => {
		const counts = new Map<string, number>();
		for (const item of matching) counts.set(item.typeName, (counts.get(item.typeName) ?? 0) + 1);
		return [
			{ value: ALL, label: "All", count: matching.length },
			...(matchingOutfits.length > 0 ? [{ value: OUTFITS, label: "Outfits", count: matchingOutfits.length }] : []),
			...[...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, count]) => ({ value: name, label: name, count })),
		];
	}, [matching, matchingOutfits]);
	const active = chips.some((c) => c.value === filter) ? filter : ALL;

	const groups = useMemo(() => {
		const byType = new Map<string, ClosetClothing[]>();
		for (const item of matching) {
			if (active !== ALL && item.typeName !== active) continue;
			byType.set(item.typeName, [...(byType.get(item.typeName) ?? []), item]);
		}
		return [...byType.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([heading, items]) => ({ heading, items: sortByRank(items, (i) => i.order) }));
	}, [matching, active]);

	const toggle = (set: Set<string>, id: string, apply: (next: Set<string>) => void) => {
		const next = new Set(set);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		apply(next);
	};

	const showOutfits = (active === ALL || active === OUTFITS) && matchingOutfits.length > 0;

	return (
		<>
			<div className="flex flex-col gap-2 px-3 pt-3 pb-2">
				<div className="relative">
					<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
					<input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search color, brand, line…"
						aria-label="Search your wardrobe"
						className="recessed focus-visible:recessed-focus text-body h-10 w-full rounded-(--control-radius) pr-2.5 pl-9 outline-none"
					/>
				</div>
				<FilterChips label="Filter" value={active} onValueChange={setFilter} options={chips} className="mx-0 px-0" />
			</div>
			<ScrollArea className="min-h-0 flex-1">
				<div className="flex flex-col gap-4 px-3 pt-1 pb-4">
					{showOutfits && (
						<Group heading="Outfits" count={matchingOutfits.length}>
							{matchingOutfits.map((o) => (
								<PickTile
									key={o.id}
									content={{
										title: o.name,
										subtitle: `${o.items.length} piece${o.items.length === 1 ? "" : "s"}`,
										imageKey: o.imageKey ?? firstPieceImageKey(o.items),
										fallbackIcon: <CoatHanger />,
									}}
									selected={outfitIds.has(o.id)}
									onToggle={() => toggle(outfitIds, o.id, setOutfitIds)}
								/>
							))}
						</Group>
					)}
					{active !== OUTFITS &&
						groups.map((group) => (
							<Group key={group.heading} heading={group.heading} count={group.items.length}>
								{group.items.map((item) => (
									<PickTile
										key={item.id}
										content={clothingTileContent(item)}
										itemId={item.id}
										selected={pieces.has(item.id)}
										onToggle={() => toggle(pieces, item.id, setPieces)}
									/>
								))}
							</Group>
						))}
					{groups.length === 0 && !showOutfits && <p className="text-body text-muted-foreground py-10 text-center">No matches.</p>}
				</div>
			</ScrollArea>
		</>
	);
}

function Group({ heading, count, children }: { heading: string; count: number; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-1.5">
			<p className="text-eyebrow text-muted-foreground px-0.5 uppercase">
				{heading} <span className="font-normal tabular-nums">{count}</span>
			</p>
			<TileList className="justify-center min-[400px]:justify-start">{children}</TileList>
		</section>
	);
}

/** A tile you tap to choose: a check in the corner and a brand ring when chosen. */
function PickTile({ content, itemId, selected, onToggle }: { content: TileContent; itemId?: string; selected: boolean; onToggle: () => void }) {
	function onKeyDown(event: KeyboardEvent) {
		if (event.key === " " || event.key === "Enter") {
			event.preventDefault();
			onToggle();
		}
	}
	return (
		<Tile
			content={content}
			role="checkbox"
			aria-checked={selected}
			aria-label={content.label ?? content.title}
			tabIndex={0}
			onClick={onToggle}
			onKeyDown={onKeyDown}
			data-testid="sheet-piece"
			data-selected={selected || undefined}
			className={cn(
				"cursor-pointer outline-none focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] active:cursor-pointer",
				selected && "shadow-[var(--shadow-raised),0_0_0_2px_var(--brand)]",
			)}
			badges={
				<>
					{itemId && <PlaceBadge itemId={itemId} />}
					<span
						aria-hidden
						className={cn(
							"grid size-5 place-items-center rounded-full transition-colors duration-(--dur-fast)",
							selected ? "bg-brand text-brand-foreground" : "bg-card/90 shadow-[0_0_0_1px_rgb(0_0_0/0.18)]",
						)}
					>
						{selected && <Check className="size-3 stroke-3" />}
					</span>
				</>
			}
		/>
	);
}

function DaysStep({
	days,
	targets,
	setTargets,
	lanesAllowed,
}: {
	days: { day: Date; key: string; count: number }[];
	targets: Set<string>;
	setTargets: (next: Set<string>) => void;
	lanesAllowed: boolean;
}) {
	const allDays = days.length > 0 && days.every((d) => targets.has(d.key));

	function set(key: string, on: boolean) {
		const next = new Set(targets);
		if (on) next.add(key);
		else next.delete(key);
		setTargets(next);
	}

	function setAllDays(on: boolean) {
		const next = new Set(targets);
		for (const d of days) {
			if (on) next.add(d.key);
			else next.delete(d.key);
		}
		setTargets(next);
	}

	return (
		<ScrollArea className="min-h-0 flex-1">
			<div className="flex flex-col gap-4 px-3 py-3">
				<section className="flex flex-col gap-1.5">
					<div className="flex items-center justify-between px-0.5">
						<p className="text-eyebrow text-muted-foreground uppercase">Days</p>
						<Button variant="ghost" size="sm" onClick={() => setAllDays(!allDays)}>
							{allDays ? "Clear days" : "Every trip day"}
						</Button>
					</div>
					<div className="card-surface flex flex-col overflow-hidden rounded-xl p-1">
						{days.map((d) => (
							<TargetRow
								key={d.key}
								checked={targets.has(d.key)}
								onChange={(on) => set(d.key, on)}
								title={format(d.day, "EEEE, MMM d")}
								meta={d.count === 0 ? "Nothing yet" : `${d.count} ${d.count === 1 ? "piece" : "pieces"}`}
							/>
						))}
					</div>
				</section>
				<section className="flex flex-col gap-1.5">
					<p className="text-eyebrow text-muted-foreground px-0.5 uppercase">Lanes</p>
					<div className="card-surface flex flex-col overflow-hidden rounded-xl p-1">
						<TargetRow
							checked={lanesAllowed && targets.has(EVERY_DAY)}
							onChange={(on) => set(EVERY_DAY, on)}
							disabled={!lanesAllowed}
							icon={<Layers />}
							title="Every day"
							meta={lanesAllowed ? "Worn the whole trip" : "Outfits go on days"}
						/>
						<TargetRow
							checked={lanesAllowed && targets.has(BACKUP)}
							onChange={(on) => set(BACKUP, on)}
							disabled={!lanesAllowed}
							icon={<LifeBuoy />}
							title="Backup"
							meta={lanesAllowed ? "Spares, just in case" : "Outfits go on days"}
						/>
					</div>
				</section>
			</div>
		</ScrollArea>
	);
}

function TargetRow({
	checked,
	onChange,
	disabled,
	icon,
	title,
	meta,
}: {
	checked: boolean;
	onChange: (on: boolean) => void;
	disabled?: boolean;
	icon?: ReactNode;
	title: string;
	meta: string;
}) {
	return (
		<label
			data-testid="sheet-target"
			className={cn(
				"hover-hover:hover:bg-accent/60 flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 transition-colors duration-(--dur-fast)",
				checked && "bg-accent",
				disabled && "cursor-not-allowed opacity-50",
			)}
		>
			<Checkbox checked={checked} onCheckedChange={onChange} disabled={disabled} />
			{icon && <span className="text-brand [&_svg]:size-4">{icon}</span>}
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="text-body font-medium">{title}</span>
				<span className="text-meta text-muted-foreground">{meta}</span>
			</span>
		</label>
	);
}
