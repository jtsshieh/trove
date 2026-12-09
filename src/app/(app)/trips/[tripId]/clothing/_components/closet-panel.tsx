"use client";

import { CalendarPlus, Minus, Plus, Search, Shirt, X } from "lucide-react";
import { CoatHanger } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { DragSource } from "@/components/dnd";
import { FilterChips } from "@/components/filter-chips";
import { PlaceBadge } from "@/components/places/place-filter";
import { Tile, TileBadge, TileList } from "@/components/tile";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { OutfitWithItems } from "@/app/(app)/closet/outfits/_data/fetchers";
import { clothingTileContent } from "@/lib/clothing-tile";
import { generateClothingName } from "@/lib/generate-clothing-name";
import { sortByRank } from "@/lib/dnd/lexorank";
import type { Zone } from "@/lib/dnd/zone";
import { effectiveBringing, remaining, type BringMap } from "@/lib/reuse";

import { setClothingBringing } from "../_data/api";
import { useAddClothingToDays } from "../_data/mutations";
import { clothingBoardKeys } from "../_data/queries";
import { firstPieceImageKey, type ClothingWithImages } from "@/lib/item-images";

type ClosetClothing = ClothingWithImages & { type: { name: string; category: string }; brand?: { logoKey: string | null } | null };

const ALL_TYPES = "__all";

/**
 * The wardrobe side-panel, docked as a fixed sidebar column (no overlay/blur).
 * A search box over a draggable catalog — drag a piece straight onto a day,
 * outfit, or the Universal/Backup lanes. Each piece shows how many of the owned
 * units are still free to place ("N left" / "used") given the per-trip bringing
 * count, with an inline stepper to change how many come along.
 */
export function ClosetSidebar({
	tripId,
	clothing,
	outfits,
	placed,
	bringOverrides,
	onClose,
}: {
	tripId: string;
	clothing: ClosetClothing[];
	/** The user's reusable outfit templates, draggable onto a day. */
	outfits: OutfitWithItems[];
	/** Provision count per clothing id this trip (drives "N left"). */
	placed: Map<string, number>;
	/** Per-trip bringing overrides; absent → owned quantity. */
	bringOverrides: BringMap;
	onClose: () => void;
}) {
	const closetZone: Zone = { kind: "closet", ownerId: tripId };

	return (
		<aside data-testid="closet-panel" className="card-surface flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl">
			<div className="flex items-center gap-2 px-3 pt-2.5">
				<Shirt className="text-brand size-4" />
				<span className="text-heading">Closet</span>
				<Button variant="ghost" size="icon-sm" className="ml-auto" onClick={onClose} aria-label="Hide closet">
					<X />
				</Button>
			</div>

			<Tabs defaultValue="clothes" className="min-h-0 flex-1 gap-0 overflow-hidden">
				<div className="p-3 pb-2">
					<TabsList className="w-full">
						<TabsTrigger value="clothes">
							<Shirt />
							Clothes
						</TabsTrigger>
						<TabsTrigger value="outfits">
							<CoatHanger />
							Outfits
						</TabsTrigger>
					</TabsList>
				</div>

				<TabsContent value="clothes" className="flex min-h-0 flex-1 flex-col overflow-hidden">
					<ClothesTab tripId={tripId} clothing={clothing} zone={closetZone} placed={placed} bringOverrides={bringOverrides} />
				</TabsContent>

				<TabsContent value="outfits" className="flex min-h-0 flex-1 flex-col overflow-hidden">
					<OutfitsTab outfits={outfits} zone={closetZone} />
				</TabsContent>
			</Tabs>
		</aside>
	);
}

/** Searchable, draggable clothing catalog (grouped by type). */
function ClothesTab({
	tripId,
	clothing,
	zone,
	placed,
	bringOverrides,
}: {
	tripId: string;
	clothing: ClosetClothing[];
	zone: Zone;
	placed: Map<string, number>;
	bringOverrides: BringMap;
}) {
	const [query, setQuery] = useState("");
	const [type, setType] = useState(ALL_TYPES);

	// Every word must match somewhere in the piece's color, brand, line, type or
	// modifier, so "black lulu" finds black lululemon pieces.
	const matching = useMemo(() => {
		const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
		if (words.length === 0) return clothing;
		return clothing.filter((item) => {
			const haystack = generateClothingName(item).toLowerCase();
			return words.every((w) => haystack.includes(w));
		});
	}, [clothing, query]);

	// Type chips count what the search leaves, so they say where the matches are.
	const typeChips = useMemo(() => {
		const counts = new Map<string, number>();
		for (const item of matching) counts.set(item.typeName, (counts.get(item.typeName) ?? 0) + 1);
		return [
			{ value: ALL_TYPES, label: "All", count: matching.length },
			...[...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, count]) => ({ value: name, label: name, count })),
		];
	}, [matching]);
	const activeType = typeChips.some((c) => c.value === type) ? type : ALL_TYPES;

	const groups = useMemo(() => {
		const byType = new Map<string, ClosetClothing[]>();
		for (const item of matching) {
			if (activeType !== ALL_TYPES && item.typeName !== activeType) continue;
			const list = byType.get(item.typeName) ?? [];
			list.push(item);
			byType.set(item.typeName, list);
		}
		return [...byType.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([heading, items]) => ({
				heading,
				// Within a type, follow the wardrobe's manual order (lexorank).
				items: sortByRank(items, (i) => i.order),
			}));
	}, [matching, activeType]);

	if (clothing.length === 0) {
		return (
			<div className="p-4">
				<EmptyState icon={<Shirt />} title="Your wardrobe is empty" description="Add clothing in your wardrobe, then drag it onto a day." />
			</div>
		);
	}

	return (
		<>
			<div className="px-3 pb-2">
				<div className="relative">
					<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
					<input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search color, brand, line…"
						aria-label="Search your wardrobe"
						className="recessed focus-visible:recessed-focus text-label h-8 w-full rounded-(--control-radius) pr-2.5 pl-9 outline-none transition-[background-color,box-shadow] duration-(--dur-fast)"
					/>
				</div>
			</div>

			<div className="px-3 pb-2">
				<FilterChips label="Clothing type" value={activeType} onValueChange={setType} options={typeChips} className="max-sm:mx-0 max-sm:px-0" />
			</div>

			<ScrollArea className="min-h-0 flex-1">
				<div className="flex flex-col gap-4 px-3 pt-1 pb-3">
					{groups.length === 0 ? (
						<p className="text-body text-muted-foreground px-1 py-8 text-center">No matches.</p>
					) : (
						groups.map((group) => (
							<div key={group.heading} className="flex flex-col gap-1.5">
								<p className="text-eyebrow text-muted-foreground px-0.5 uppercase">
									{group.heading} <span className="font-normal tabular-nums">{group.items.length}</span>
								</p>
								<TileList>
									{group.items.map((item) => (
										<ClosetPiece
											key={item.id}
											tripId={tripId}
											item={item}
											zone={zone}
											placedCount={placed.get(item.id) ?? 0}
											bringing={effectiveBringing(bringOverrides, item.id, item.quantity)}
										/>
									))}
								</TileList>
							</div>
						))
					)}
				</div>
			</ScrollArea>
		</>
	);
}

/** The user's outfit templates, each draggable onto a day to materialize it. */
function OutfitsTab({ outfits, zone }: { outfits: OutfitWithItems[]; zone: Zone }) {
	if (outfits.length === 0) {
		return (
			<div className="p-4">
				<EmptyState icon={<CoatHanger />} title="No outfits yet" description="Build outfit templates, then drag one onto a day." />
			</div>
		);
	}

	return (
		<ScrollArea className="min-h-0 flex-1">
			<TileList className="px-3 pt-1 pb-3">
				{outfits.map((outfit) => (
					<ClosetOutfit key={outfit.id} outfit={outfit} zone={zone} />
				))}
			</TileList>
		</ScrollArea>
	);
}

/** A draggable outfit template: its cover, name and piece count, as a tile. */
function ClosetOutfit({ outfit, zone }: { outfit: OutfitWithItems; zone: Zone }) {
	const cover = outfit.imageKey ?? firstPieceImageKey(outfit.items);
	const count = outfit.items.length;

	return (
		<DragSource id={outfit.id} type="outfit" zone={zone}>
			{({ ref, handleRef, isDragging }) => (
				<Tile
					ref={(node) => {
						ref(node);
						handleRef(node);
					}}
					content={{ title: outfit.name, subtitle: `${count} piece${count === 1 ? "" : "s"}`, imageKey: cover, fallbackIcon: <CoatHanger /> }}
					isDragging={isDragging}
					data-testid="closet-outfit"
					data-name={outfit.name}
					aria-label={`Drag ${outfit.name} onto a day`}
				/>
			)}
		</DragSource>
	);
}

function ClosetPiece({
	tripId,
	item,
	zone,
	placedCount,
	bringing,
}: {
	tripId: string;
	item: ClosetClothing;
	zone: Zone;
	placedCount: number;
	bringing: number;
}) {
	const name = generateClothingName(item);
	const queryClient = useQueryClient();
	const addToDays = useAddClothingToDays(tripId);
	// Instant local bringing so the stepper AND the "left" badge update together on
	// +/- without waiting for the round-trip. Server writes are debounced to the final
	// value AND serialized through one promise chain: rapid clicks would otherwise
	// fire overlapping requests that race (an older write completing last would
	// drop a click), so we coalesce into one in-order upsert.
	const [value, setValue] = useState(bringing);
	const [, startTransition] = useTransition();
	const dirtyRef = useRef(false);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const chainRef = useRef<Promise<unknown>>(Promise.resolve());
	// Re-sync from the server only when there's no local edit in flight.
	useEffect(() => {
		if (!dirtyRef.current) setValue(bringing);
	}, [bringing]);

	function step(delta: number) {
		setValue((current) => {
			const clamped = Math.max(0, Math.min(999, current + delta));
			if (clamped === current) return current;
			dirtyRef.current = true;
			if (timerRef.current) clearTimeout(timerRef.current);
			timerRef.current = setTimeout(() => {
				startTransition(async () => {
					chainRef.current = chainRef.current
						.catch(() => {})
						.then(() =>
							setClothingBringing(tripId, {
								clothingId: item.id,
								bringing: clamped,
							}),
						);
					await chainRef.current;
					dirtyRef.current = false;
					// Reconcile the board-derived "N left" with the persisted bringing.
					await queryClient.invalidateQueries({
						queryKey: clothingBoardKeys.board(tripId),
					});
				});
			}, 250);
			return clamped;
		});
	}

	async function spreadAcrossDays() {
		try {
			const res = await addToDays.mutateAsync(item.id);
			toast.success(res.message);
		} catch {
			// The hook's onError already toasts the failure.
		}
	}

	const left = remaining(placedCount, value);
	const fullyUsed = left === 0;
	// Single-quantity pieces are implicitly "bring 1": the per-trip stepper and the
	// "N left" capacity badge are noise for them (they're either placed or not), so
	// those only surface for multi-quantity items that actually need allocating.
	const multiQty = item.quantity > 1;
	const content = clothingTileContent(item);

	return (
		<div className="flex min-w-0 flex-col gap-1" data-testid="closet-entry" data-name={name}>
			<DragSource id={item.id} type="clothing" zone={zone}>
				{({ ref, handleRef, isDragging }) => (
					// The whole tile is the drag handle (matches the board's pieces). A
					// fully-used piece is dimmed but STILL draggable: over-allocating
					// past the bringing count simply counts as reuse.
					<Tile
						ref={(node) => {
							ref(node);
							handleRef(node);
						}}
						content={content}
						isDragging={isDragging}
						dimmed={fullyUsed}
						data-testid="closet-piece"
						data-name={name}
						data-used={fullyUsed || undefined}
						aria-label={`Drag ${name} onto the board`}
						badges={
							<>
								<PlaceBadge itemId={item.id} />
								{multiQty && (
									<TileBadge
										tone={fullyUsed ? "muted" : "plain"}
										data-testid="closet-left"
										className={fullyUsed ? undefined : "text-brand-ink"}
										title={`${placedCount} of ${value} placed${fullyUsed ? "" : ` · ${left} still to place`}`}
									>
										{fullyUsed ? "used" : `${left} left`}
									</TileBadge>
								)}
							</>
						}
						actions={
							<Button
								size="icon-xs"
								variant="ghost"
								className="bg-card/85 shrink-0 shadow-sm backdrop-blur-sm"
								disabled={addToDays.isPending}
								onClick={spreadAcrossDays}
								title="Add to every day"
								aria-label={`Add ${name} to every day`}
							>
								<CalendarPlus />
							</Button>
						}
					/>
				)}
			</DragSource>
			{multiQty && <BringStepper name={name} value={value} owned={item.quantity} onStep={step} />}
		</div>
	);
}

/** Inline +/- control for the per-trip "bringing" count (presentational). Narrow
 * enough to sit under a card. */
function BringStepper({ name, value, owned, onStep }: { name: string; value: number; owned: number; onStep: (delta: number) => void }) {
	return (
		<div
			className="text-meta text-muted-foreground flex items-center justify-between gap-1 px-0.5"
			data-testid="bring-stepper"
			title={`Bringing ${value} of ${owned}`}
		>
			<Button size="icon-xs" variant="ghost" disabled={value <= 0} onClick={() => onStep(-1)} aria-label={`Bring one fewer ${name}`}>
				<Minus />
			</Button>
			<span className="tabular-nums">
				<span className="sr-only">Bringing </span>
				<span data-testid="bring-value" className="text-label text-foreground font-semibold">
					{value}
				</span>
				<span className="text-muted-foreground/70"> / {owned}</span>
			</span>
			<Button size="icon-xs" variant="ghost" disabled={value >= 999} onClick={() => onStep(1)} aria-label={`Bring one more ${name}`}>
				<Plus />
			</Button>
		</div>
	);
}
