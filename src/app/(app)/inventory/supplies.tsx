"use client";

import {
	ArrowRightLeft,
	ChevronRight,
	CircleCheck,
	Ellipsis,
	House,
	Minus,
	PackagePlus,
	Paperclip,
	Play,
	Plus,
	RefreshCw,
	Truck,
	WashingMachine,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { DragSource } from "@/components/dnd";
import { PlaceSelect } from "@/components/places/place-fields";
import { Checkbox } from "@/components/ui/checkbox";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getApp } from "@/lib/apps";
import { usePlaces } from "@/lib/places";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import type { Zone } from "@/lib/dnd/zone";
import type { PlacePath } from "@/lib/place-paths";
import { cn } from "@/lib/utils";

import type { BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import {
	useFinishBathroomUnit,
	useMoveBathroomUnits,
	useOpenBathroomUnit,
	useRefillBathroomUnit,
	useUseOneBathroomVariant,
} from "@/app/(app)/bathroom/_data/mutations";

import { BuyForm } from "./_components/buy-units";
import { SupplyHomesForm } from "./supply-homes-dialog";
import { homeFor, restockOf, supplyTitle, type SupplyMove, type SupplyRow } from "./board-model";
import { SpotTag, Thumb } from "./place-row";

/**
 * Consumables and towels on the board, under the place that holds them. Each
 * size is one row that says what the user would: "1 in use · 3 stored". The
 * everyday step sits on the row (Finished, which brings the next stored one into
 * use; Refill, when a pouch is at hand; Start one, when none is in use), and the
 * rest (bring one over, buy, move, remove) sits behind ⋯. Drag a row onto a place
 * to move it there (see `supplyMoves`), or tick several and move them together.
 */
export function SuppliesGroup({
	rows,
	placeId,
	paths,
	selected,
	dragCount,
	onToggle,
	onToggleAll,
	onPutOn,
}: {
	rows: SupplyRow[];
	placeId: string | null;
	paths: PlacePath[];
	/** The board's selection, by drag id: items and supplies move together. */
	selected: Set<string>;
	/** How many things a drag of a selected row carries. */
	dragCount: number;
	onToggle: (key: string) => void;
	onToggleAll: () => void;
	/** Put one of a consumable on a thing (a screen protector on a phone). */
	onPutOn?: (row: SupplyRow) => void;
}) {
	const app = getApp("bathroom")!;
	const units = rows.reduce((n, r) => n + r.inUse + r.stored + r.away + r.refills, 0);
	const all = rows.every((r) => selected.has(supplyDragId(r.variant.id)));
	return (
		<section aria-labelledby="places-group-supplies">
			<div className="mb-2 flex min-h-7 items-center gap-2 px-1">
				<app.icon className="size-4 shrink-0" style={{ color: app.accent.base }} strokeWidth={2} />
				<h3 id="places-group-supplies" className="text-heading">
					Supplies
				</h3>
				<span className="text-meta text-muted-foreground tabular-nums">{units}</span>
				<Button type="button" variant="ghost" size="xs" className="text-muted-foreground ml-auto" onClick={onToggleAll}>
					{all ? "Deselect" : "Select all"}
				</Button>
				<Link href="/inventory/stock" className="text-meta text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 rounded-sm px-1">
					Restock <ChevronRight className="size-3" />
				</Link>
			</div>
			{/* Wider than item rows: a supply carries its actions on the row. */}
			<div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,26rem),1fr))] gap-2">
				{rows.map((row, i) => {
					const key = supplyDragId(row.variant.id);
					const pick: Selection = { selected: selected.has(key), dragCount: selected.has(key) ? dragCount : 1, onToggle: () => onToggle(key) };
					return row.product.nature === "Launderable" ? (
						<TowelRow key={row.key} row={row} index={i} pick={pick} />
					) : (
						<ConsumableRow key={row.key} row={row} index={i} placeId={placeId} paths={paths} pick={pick} onPutOn={onPutOn} />
					);
				})}
			</div>
		</section>
	);
}

/** Supply rows drag out to places; nothing drops back into the list. */
const SUPPLY_ZONE: Zone = { kind: "place", ownerId: "" };

/** A supply row's drag id, which is also its key in the board's selection. */
export const supplyDragId = (variantId: string) => `supply:${variantId}`;

/** A row's place in the board's selection. */
type Selection = { selected: boolean; dragCount: number; onToggle: () => void };

function RowShell({ row, index, pick, children, counts }: { row: SupplyRow; index: number; pick: Selection; children: ReactNode; counts: ReactNode }) {
	// A size with its own photo (a refill pouch) shows it, not the product's bottle.
	const base = bathroomTileContent(row.product);
	const content = row.variant.imageKey ? { ...base, imageKey: row.variant.imageKey, flipImageKey: null } : base;
	const detail = [row.detail, row.forHome && `for ${row.forHome}`].filter(Boolean).join(" · ");
	const title = supplyTitle(row.product);
	return (
		<DragSource id={supplyDragId(row.variant.id)} type="placeRow" zone={SUPPLY_ZONE}>
			{({ ref, isDragging }) => (
				<div
					ref={ref}
					data-testid="supply-row"
					data-item-id={row.product.id}
					data-selected={pick.selected || undefined}
					data-dragging={isDragging || undefined}
					style={{ animationDelay: `${Math.min(index, 18) * 14}ms` }}
					className={cn(
						// A container: the row lays out by its own width, not the window's, as the board's panes squeeze it.
						"raised animate-rise @container relative min-w-0 cursor-grab rounded-xl",
						// As variants, so they win over `raised`'s own shadow and fill.
						"data-selected:bg-accent data-selected:bg-none data-selected:shadow-[var(--shadow-raised),0_0_0_1.5px_var(--brand)]",
						"data-dragging:z-50 data-dragging:cursor-grabbing data-dragging:shadow-[var(--shadow-card-hover)]",
					)}
				>
					{isDragging && pick.dragCount > 1 && (
						<span className="raised-accent text-eyebrow text-primary-foreground absolute -top-2 -right-2 z-20 grid h-5 min-w-5 place-items-center rounded-full px-1.5 tabular-nums">
							{pick.dragCount}
						</span>
					)}
					{/* Narrow, the spot tag drops under the lines so the name keeps its room. */}
					<div
						className={cn(
							"grid min-h-16 grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-2.5 py-2 pr-1.5 pl-1",
							"[grid-template-areas:'check_thumb_text_actions'_'check_thumb_spot_actions']",
							"@xl:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] @xl:[grid-template-areas:'check_thumb_text_spot_actions']",
						)}
					>
						{/* The box stays a click: pressing it never starts a drag. */}
						<span className="grid size-9 place-items-center [grid-area:check]" onPointerDown={(e) => e.stopPropagation()}>
							<Checkbox checked={pick.selected} onCheckedChange={pick.onToggle} aria-label={`Select ${[title, detail].filter(Boolean).join(" · ")}`} />
						</span>
						<Thumb content={content} className="[grid-area:thumb]" />
						{/* Three lines: what it is, which one (same-named supplies tell apart here), and how many. */}
						<span className="flex min-w-0 flex-col [grid-area:text]">
							<span className="text-label truncate font-semibold" title={content.label}>
								{title}
							</span>
							{detail && <span className="text-meta text-muted-foreground truncate">{detail}</span>}
							<span className="text-meta text-foreground/75 truncate tabular-nums">{counts}</span>
						</span>
						<SpotTag spots={row.spots} className="mt-1 justify-self-start [grid-area:spot] @xl:mt-0" />
						<span className="flex items-center gap-1 [grid-area:actions]">{children}</span>
					</div>
				</div>
			)}
		</DragSource>
	);
}

/** "1 in use", in the board's in-use color, ahead of the plain counts. */
function Counts({ inUse, rest, noneInUse }: { inUse: number; rest: (string | false)[]; noneInUse?: string }) {
	const tail = rest.filter(Boolean).join(" · ");
	return (
		<>
			{inUse > 0 ? <span className="text-brand-ink font-medium">{inUse} in use</span> : noneInUse}
			{tail && (inUse > 0 || noneInUse ? ` · ${tail}` : tail)}
		</>
	);
}

/** "2 stored left at Dorm", or none. */
const storedLeft = (n: number, at: string) => `${n || "None"} stored left at ${at}`;

/** "refill pouch" → "refill pouches". */
const plural = (word: string, n: number) => (n === 1 ? word : /(s|x|z|ch|sh)$/.test(word) ? `${word}es` : `${word}s`);

type Elsewhere = { placeId: string; name: string; count: number; restock?: boolean };

/**
 * The place outside the viewed one to bring some variants' stored units from:
 * where it restocks from when that has any, else the one holding the most.
 */
function bestElsewhere(variants: BathroomVariantWithStock[], placeId: string, paths: PlacePath[], restock: string | null): Elsewhere | null {
	const inside = new Set(paths.filter((p) => p.chain.includes(placeId)).map((p) => p.id));
	const counts = new Map<string, number>();
	for (const v of variants)
		for (const [id, s] of Object.entries(v.stock.byPlace)) if (!inside.has(id) && s.inStock > 0) counts.set(id, (counts.get(id) ?? 0) + s.inStock);
	// The restock place's spots count as the restock place.
	const backup = restock ? paths.filter((p) => p.chain.includes(restock) && !inside.has(p.id)).reduce((n, p) => n + (counts.get(p.id) ?? 0), 0) : 0;
	if (restock && backup > 0) return { placeId: restock, name: paths.find((p) => p.id === restock)?.path ?? "", count: backup, restock: true };
	const [best] = [...counts].filter(([id]) => paths.some((p) => p.id === id)).sort((a, b) => b[1] - a[1]);
	return best ? { placeId: best[0], name: paths.find((p) => p.id === best[0])!.path, count: best[1] } : null;
}

/** Running supply moves (see `supplyParts`), one after another. Resolves to how many units moved. */
export function useMoveSupplies() {
	const move = useMoveBathroomUnits();
	return {
		isPending: move.isPending,
		run: async (moves: SupplyMove[], toPlaceId: string) => {
			let moved = 0;
			for (const { variantId, fromPlaceId, count, states } of moves) {
				const { updated } = await move.mutateAsync({ variantId, input: { fromPlaceId, toPlaceId, count, states } });
				moved += updated;
			}
			return moved;
		},
	};
}

/** Moving some of a row's stored units to a place, from each spot they sit in, the one in use left where it is. */
function useMoveStored() {
	const move = useMoveBathroomUnits();
	return {
		isPending: move.isPending,
		run: async (row: SupplyRow, toPlaceId: string, count = row.stored) => {
			let left = count;
			let moved = 0;
			for (const { placeId, count: here } of row.storedAt) {
				if (left <= 0 || placeId === toPlaceId) continue;
				const { updated } = await move.mutateAsync({
					variantId: row.variant.id,
					input: { fromPlaceId: placeId || null, toPlaceId, count: Math.min(here, left) },
				});
				left -= updated;
				moved += updated;
			}
			return moved;
		},
	};
}

/**
 * One consumable size at a place. Not placed yet (`placeId` null), it can only be
 * moved to a place or removed: it's used where it's kept.
 */
function ConsumableRow({
	row,
	index,
	placeId: viewId,
	paths,
	pick,
	onPutOn,
}: {
	row: SupplyRow;
	index: number;
	placeId: string | null;
	paths: PlacePath[];
	pick: Selection;
	onPutOn?: (row: SupplyRow) => void;
}) {
	const placed = viewId !== null;
	const placeId = viewId ?? "";
	const router = useRouter();
	const places = usePlaces();
	const start = useOpenBathroomUnit();
	const finish = useFinishBathroomUnit();
	const refill = useRefillBathroomUnit();
	const removeOne = useUseOneBathroomVariant();
	const move = useMoveBathroomUnits();
	const [dialog, setDialog] = useState<"buy" | "move" | "homes" | null>(null);

	const { product, variant } = row;
	const title = supplyTitle(product);
	const here = paths.find((p) => p.id === placeId)?.path ?? "Not placed";
	const isRefill = variant.isRefill;
	const refillVariants = product.variants.filter((v) => v.isRefill);
	const refillWord = refillVariants[0]?.label?.trim().toLowerCase() || "refill";
	// Its home in this top-level place, where one goes into use, and that home's stock.
	const home = placed ? homeFor(product, placeId, paths) : null;
	const atHome = !!home && paths.find((p) => p.id === placeId)?.chain.includes(home.placeId);
	const restockFrom = home ? (home.stockPlaceId ?? restockOf(home.placeId, places)) : placed ? restockOf(placeId, places) : null;
	// Away from its home (its stock, or elsewhere in the place), starting one puts it in use at home.
	const startAt = home && !atHome ? home.placeId : placeId;
	const homeInUse = home
		? paths
				.filter((p) => p.chain.includes(home.placeId))
				.reduce((n, p) => n + product.variants.filter((v) => !v.isRefill).reduce((m, v) => m + (v.stock.byPlace[p.id]?.open ?? 0), 0), 0)
		: 0;
	const storedElsewhere = isRefill || !placed ? null : bestElsewhere([variant], placeId, paths, restockFrom);
	const refillElsewhere = !isRefill && placed && row.refills === 0 ? bestElsewhere(refillVariants, placeId, paths, restockFrom) : null;
	const nameOf = (id: string | null) => paths.find((p) => p.id === id)?.path ?? "";
	// The unit in use at the viewed place itself comes first, then one in a spot.
	const bottleAt = row.inUseAt.includes(placeId) ? placeId : (row.inUseAt[0] ?? placeId);
	const busy = start.isPending || finish.isPending || refill.isPending || removeOne.isPending || move.isPending;

	// Where bought ones go (the home's stock, else the home, else here), and where one goes into use.
	const buyInto = restockFrom ?? home?.placeId ?? placeId;
	const useAt = home?.placeId ?? placeId;
	const inUseAtUse = home ? homeInUse : row.inUse;

	const canRefill = placed && !isRefill && row.inUse > 0 && (row.refills > 0 || !!refillElsewhere);
	const canFinish = placed && !isRefill && row.inUse > 0;
	// Spares in the home's stock count as at hand: starting one brings one from there.
	const spareInStock = storedElsewhere?.restock ? storedElsewhere.count : 0;
	const canStart = placed && !isRefill && row.inUse === 0 && (row.stored > 0 || spareInStock > 0) && (atHome || !home || homeInUse === 0);
	// Ran out here: the row stays, so what's missing shows, with buying more as its step.
	const empty = !isRefill && row.inUse + row.stored + row.away + row.refills + spareInStock === 0;

	const restock = { label: "Restock", onClick: () => router.push("/inventory/stock") };

	function bringAndStart(from: Elsewhere) {
		// Awaited rather than given callbacks: offered from a toast after the last one
		// here is finished, this row may be gone by the time it runs.
		start
			.mutateAsync({ variantId: variant.id, input: { placeId, fromPlaceId: from.placeId } })
			.then(({ sealedLeft }) => toast.success(`Brought ${title} from ${from.name} into use`, { description: storedLeft(sealedLeft, from.name) }))
			.catch(() => {
				// The mutation already showed a toast.
			});
	}

	function startOne() {
		start.mutate(
			// At home it comes from home or its stock; from elsewhere, from right here.
			{ variantId: variant.id, input: startAt === placeId ? { placeId } : { placeId: startAt, fromPlaceId: row.storedAt[0]?.placeId || null } },
			{
				onSuccess: ({ sealedLeft, broughtFromId }) =>
					startAt !== placeId
						? toast.success(`Started a ${title} at ${nameOf(startAt)}`, { description: storedLeft(sealedLeft, here) })
						: toast.success(broughtFromId ? `Brought ${title} from ${nameOf(broughtFromId)} into use` : `Started a ${title}`, {
								description: storedLeft(sealedLeft, broughtFromId ? nameOf(broughtFromId) : here),
							}),
			},
		);
	}

	function finishOne() {
		finish.mutate(
			{ variantId: variant.id, input: { placeId: bottleAt } },
			{
				onSuccess: ({ openedNext, stillOpen, sealedLeft, broughtFromId }) => {
					if (openedNext && broughtFromId)
						toast.success(`Finished ${title} · the next one came from ${nameOf(broughtFromId)}`, {
							description: storedLeft(sealedLeft, nameOf(broughtFromId)),
						});
					else if (openedNext) toast.success(`Finished ${title} · the next one is in use`, { description: storedLeft(sealedLeft, here) });
					else if (stillOpen > 0) toast.success(`Finished ${title}`, { description: `${stillOpen} still in use at ${here}` });
					else if (storedElsewhere)
						toast.success(`Finished ${title}`, {
							description: `None stored at ${here} · ${storedElsewhere.count} at ${storedElsewhere.name}`,
							action: { label: `Bring one from ${storedElsewhere.name}`, onClick: () => bringAndStart(storedElsewhere) },
							duration: 10_000,
						});
					else toast.success(`That was the last ${title}`, { description: "None stored anywhere.", action: restock, duration: 10_000 });
				},
			},
		);
	}

	function refillOne() {
		const from = row.refills > 0 ? (row.refillsAt.includes(bottleAt) ? bottleAt : row.refillsAt[0]) : refillElsewhere!.placeId;
		const fromName = paths.find((p) => p.id === from)?.path ?? here;
		refill.mutate(
			{ variantId: variant.id, input: { placeId: bottleAt, fromPlaceId: from } },
			{
				onSuccess: ({ refillsLeft }) =>
					toast.success(`Refilled ${title}`, {
						description: `Used a ${refillWord}${from === bottleAt ? "" : ` from ${fromName}`} · ${refillsLeft} left`,
						...(refillsLeft === 0 && { action: restock }),
					}),
			},
		);
	}

	function bringStored(from: Elsewhere) {
		move.mutate(
			{ variantId: variant.id, input: { fromPlaceId: from.placeId, toPlaceId: placeId, count: 1 } },
			{ onSuccess: () => toast.success(`Brought a ${title} from ${from.name}`, { description: `Stored at ${here}` }) },
		);
	}

	function removeStored() {
		removeOne.mutate(
			{ variantId: variant.id, input: { placeId: row.storedAt[0].placeId || null, state: "InStock" } },
			{ onSuccess: () => toast.success(`Removed a stored ${title}`) },
		);
	}

	// Refill leads when a pouch is at hand: topping up comes before a new bottle.
	const primary = canRefill ? "refill" : canFinish ? "finish" : canStart ? "start" : empty && placed ? "restock" : null;
	const secondary = canRefill && canFinish ? "finish" : null;
	const ACTIONS = {
		refill: { label: "Refill", icon: RefreshCw, run: refillOne, pending: refill.isPending },
		finish: { label: "Finished", icon: CircleCheck, run: finishOne, pending: finish.isPending },
		start: {
			label: startAt === placeId ? "Start one" : `Start one at ${paths.find((p) => p.id === startAt)?.name}`,
			icon: Play,
			run: startOne,
			pending: start.isPending,
		},
		restock: { label: "Restock", icon: PackagePlus, run: () => setDialog("buy"), pending: false },
	};

	const counts = empty ? (
		<span className="text-destructive font-medium">None left</span>
	) : isRefill ? (
		<Counts inUse={0} rest={[`${row.stored} ${plural(variant.label?.trim().toLowerCase() || "refill", row.stored)}`]} />
	) : (
		<Counts
			inUse={row.inUse}
			noneInUse={row.stored + spareInStock > 0 ? "None in use" : undefined}
			rest={[
				row.stored > 0 ? `${row.stored} stored` : storedElsewhere?.restock ? `${storedElsewhere.count} spare in ${storedElsewhere.name}` : "none stored",
				row.refills > 0
					? `${row.refills} ${row.refills === 1 ? "refill" : "refills"}`
					: !!refillElsewhere?.restock && `${refillElsewhere.count} ${refillElsewhere.count === 1 ? "refill" : "refills"} in ${refillElsewhere.name}`,
				row.away > 0 && `${row.away} on a trip`,
			]}
		/>
	);

	const name = [title, row.detail].filter(Boolean).join(" · ");

	return (
		<>
			<RowShell row={row} index={index} pick={pick} counts={counts}>
				{secondary && <RowAction {...ACTIONS[secondary]} variant="outline" disabled={busy} />}
				{/* Starting one is a setup step, quieter than the everyday Finished and Refill. */}
				{primary && <RowAction {...ACTIONS[primary]} variant={primary === "start" ? "ghost" : "outline"} disabled={busy} />}
				<DropdownMenu>
					<DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" className={NARROW_ICON} aria-label={`More for ${title}`} />}>
						<Ellipsis />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="min-w-52">
						{placed && !isRefill && row.inUse > 0 && row.stored > 0 && (
							<DropdownMenuItem onClick={startOne} disabled={busy}>
								<Plus /> Start another
							</DropdownMenuItem>
						)}
						{!isRefill && row.stored === 0 && storedElsewhere && (
							<DropdownMenuItem onClick={() => (row.inUse > 0 ? bringStored(storedElsewhere) : bringAndStart(storedElsewhere))} disabled={busy}>
								<Truck /> {row.inUse > 0 ? `Bring one from ${storedElsewhere.name}` : `Bring one from ${storedElsewhere.name} and start it`}
							</DropdownMenuItem>
						)}
						{placed && !empty && (
							<DropdownMenuItem onClick={() => setDialog("buy")}>
								<PackagePlus /> Buy more for {here}
							</DropdownMenuItem>
						)}
						<DropdownMenuItem onClick={() => setDialog("homes")}>
							<House /> Where it's used…
						</DropdownMenuItem>
						{onPutOn && !isRefill && row.stored + row.inUse > 0 && (
							<DropdownMenuItem onClick={() => onPutOn(row)}>
								<Paperclip /> Put one on…
							</DropdownMenuItem>
						)}
						{row.stored > 0 && (
							<>
								<DropdownMenuItem onClick={() => setDialog("move")}>
									<ArrowRightLeft /> {placed ? "Move stored…" : "Place…"}
								</DropdownMenuItem>
								<DropdownMenuSeparator />
								<DropdownMenuItem onClick={removeStored} disabled={busy}>
									<Minus /> Remove a stored one
								</DropdownMenuItem>
							</>
						)}
					</DropdownMenuContent>
				</DropdownMenu>
			</RowShell>

			<Dialog open={dialog === "buy"} onOpenChange={(open) => !open && setDialog(null)}>
				<DialogContent className="sm:max-w-xs">
					{dialog === "buy" && (
						<BuyForm
							variant={variant}
							sizes={product.variants}
							sizeName={(v) => [v.label?.trim() || "Standard", v.capacityMl && `${Math.round(v.capacityMl)} mL`].filter(Boolean).join(" · ")}
							name={title}
							placeId={buyInto}
							startAt={placed && inUseAtUse === 0 ? { id: useAt, name: nameOf(useAt) } : null}
							refillAt={placed && row.inUse > 0 && (atHome || !home) ? { id: bottleAt, name: nameOf(bottleAt) } : null}
							title={<DialogTitle>Buy</DialogTitle>}
							onDone={() => setDialog(null)}
						/>
					)}
				</DialogContent>
			</Dialog>
			<Dialog open={dialog === "homes"} onOpenChange={(open) => !open && setDialog(null)}>
				<DialogContent className="sm:max-w-md">
					{dialog === "homes" && <SupplyHomesForm product={product} paths={paths} onDone={() => setDialog(null)} />}
				</DialogContent>
			</Dialog>
			<Dialog open={dialog === "move"} onOpenChange={(open) => !open && setDialog(null)}>
				<DialogContent className="sm:max-w-xs">{dialog === "move" && <MoveStoredForm row={row} name={name} onDone={() => setDialog(null)} />}</DialogContent>
			</Dialog>
		</>
	);
}

/** A narrow row's actions are icons, 32px square so they stay easy to hit. */
const NARROW_ICON = "@max-md:size-8";

/**
 * One of a row's steps. Wide, its icon and label; narrow (under 28rem), the icon
 * alone, its label kept as its name and tooltip, so the row's name keeps its room.
 */
function RowAction({
	label,
	icon: Icon,
	run,
	pending,
	variant,
	disabled,
}: {
	label: string;
	icon: typeof Play;
	run: () => void;
	pending: boolean;
	variant: "outline" | "ghost";
	disabled: boolean;
}) {
	return (
		<Button
			size="sm"
			variant={variant}
			className={cn(NARROW_ICON, "@max-md:px-0")}
			aria-label={label}
			title={label}
			loading={pending}
			disabled={disabled}
			onClick={run}
		>
			{/* The icon steps aside while the button shows the spinner. */}
			{!pending && <Icon />}
			<span className="@max-md:sr-only">{label}</span>
		</Button>
	);
}

/** Where a row's stored units go, and how many; the one in use stays. */
function MoveStoredForm({ row, name, onDone }: { row: SupplyRow; name: string; onDone: () => void }) {
	const moveStored = useMoveStored();
	const [to, setTo] = useState<string | null>(null);
	const [count, setCount] = useState(row.stored);
	const amount = Math.min(Math.max(1, count), row.stored);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!to) return;
		try {
			const moved = await moveStored.run(row, to, amount);
			toast.success(`Moved ${moved} stored ${supplyTitle(row.product)}`);
			onDone();
		} catch {
			// onError toast already shown; keep it open for a retry.
		}
	}

	return (
		<form onSubmit={submit} className="flex flex-col gap-3">
			<DialogHeader>
				<DialogTitle>Move stored</DialogTitle>
				<p className="text-meta text-muted-foreground truncate">{name}</p>
			</DialogHeader>
			<div className="flex flex-col gap-1">
				<Label className="text-meta text-muted-foreground">To</Label>
				<PlaceSelect value={to} onChange={setTo} disabled={moveStored.isPending} />
			</div>
			<div className="flex items-center gap-2">
				<Label className="text-meta text-muted-foreground flex-1">How many (of {row.stored})</Label>
				<Input
					type="number"
					min={1}
					max={row.stored}
					value={amount}
					onChange={(event) => setCount(Math.max(1, Math.trunc(+event.target.value) || 1))}
					className="h-8 w-16 text-center"
					aria-label="How many to move"
				/>
			</div>
			<Button type="submit" loading={moveStored.isPending} disabled={!to}>
				Move {amount}
			</Button>
		</form>
	);
}

/** A towel's place on the board: its counts, washed and used on the Laundry tab. */
function TowelRow({ row, index, pick }: { row: SupplyRow; index: number; pick: Selection }) {
	return (
		<RowShell row={row} index={index} pick={pick} counts={<Counts inUse={row.inUse} rest={[`${row.stored} clean`, row.away > 0 && `${row.away} to wash`]} />}>
			<Link
				href="/inventory/laundry"
				aria-label="Laundry"
				title="Laundry"
				className={buttonVariants({ size: "sm", variant: "ghost", className: cn(NARROW_ICON, "@max-md:px-0") })}
			>
				<WashingMachine />
				<span className="@max-md:sr-only">Laundry</span>
			</Link>
		</RowShell>
	);
}
