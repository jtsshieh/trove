"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useVolumeUnit } from "@/components/volume-unit";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { countNote, type CountTally } from "@/lib/domains/supplies/count-model";
import type { CountStockInput } from "@/lib/domains/supplies/schemas";
import type { PlacePath } from "@/lib/place-paths";
import { cn } from "@/lib/utils";

import type { BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import { variantName } from "@/app/(app)/bathroom/_components/stock-ui";

import { supplyDetail } from "../board-model";
import { Thumb } from "../place-row";
import type { LocationStock, StockEntry } from "./stock-model";

/** One size of a supply as the count shows it: what's there now. A refill has no in use. */
interface CountSize {
	variant: BathroomVariantWithStock;
	label: string;
	inUse: number | null;
	spare: number;
}

/** A supply to count: its sizes, and where new ones would go. */
interface CountRow {
	entry: StockEntry;
	name: string;
	detail: string;
	sizes: CountSize[];
	inUseAt: string;
	spareAt: string;
}

type Draft = Record<string, { inUse?: number; spare?: number }>;

/** What's at the location of each size, sizes first and then refills. */
function countRows(stock: LocationStock, paths: PlacePath[], unit: ReturnType<typeof useVolumeUnit>): { roomId: string; rows: CountRow[] }[] {
	const scope = new Set(paths.filter((p) => p.topId === stock.location.id).map((p) => p.id));
	return stock.rooms.map((room) => ({
		roomId: room.id,
		rows: room.entries.map((entry) => {
			const { product } = entry;
			const variants = [...product.variants.filter((v) => !v.isRefill), ...product.variants.filter((v) => v.isRefill)];
			const sizes = variants.map((variant) => {
				let open = 0;
				let sealed = 0;
				for (const [id, s] of Object.entries(variant.stock.byPlace))
					if (scope.has(id)) {
						open += s.open;
						sealed += s.inStock;
					}
				const { label, volume } = variantName(variant, product.sizeUnit ?? unit);
				return {
					variant,
					label: [variant.isRefill && !/refill/i.test(label) ? `${label} refill` : label, volume].filter(Boolean).join(" · "),
					inUse: variant.isRefill ? null : open,
					spare: sealed,
				};
			});
			const { label, volume } = variantName(entry.bottle, product.sizeUnit ?? unit);
			const room = entry.home?.placeId ?? entry.roomId;
			return {
				entry,
				name: product.line || product.name,
				detail: supplyDetail(product, label, volume),
				sizes,
				inUseAt: room,
				spareAt: entry.stockId ?? room,
			};
		}),
	}));
}

/** A row's numbers by kind, as they are now or as counted. */
function tally(row: CountRow, draft: Draft | null): CountTally {
	const t = { inUse: 0, spare: 0, refills: 0 };
	for (const s of row.sizes) {
		const d = draft?.[s.variant.id];
		if (s.inUse !== null) t.inUse += d?.inUse ?? s.inUse;
		t[s.variant.isRefill ? "refills" : "spare"] += d?.spare ?? s.spare;
	}
	return t;
}

/** "1 in use · 2 spare · 1 refill", or "None". */
function tallySaid(t: CountTally) {
	return (
		[t.inUse && `${t.inUse} in use`, t.spare && `${t.spare} spare`, t.refills && `${t.refills} ${t.refills === 1 ? "refill" : "refills"}`]
			.filter(Boolean)
			.join(" · ") || "None"
	);
}

/**
 * Leaving with an unsaved count asks first: a reload or closed tab through the
 * browser's own prompt, a link inside the app through a confirm.
 */
function useLeaveGuard(dirty: boolean) {
	useEffect(() => {
		if (!dirty) return;
		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			event.preventDefault();
		};
		const onClick = (event: MouseEvent) => {
			const link = (event.target as Element | null)?.closest?.("a[href]");
			if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || event.defaultPrevented) return;
			const to = new URL(link.href, window.location.href);
			if (to.origin === window.location.origin && to.pathname === window.location.pathname) return;
			if (!window.confirm("Leave without saving the count?")) {
				event.preventDefault();
				event.stopPropagation();
			}
		};
		window.addEventListener("beforeunload", onBeforeUnload);
		document.addEventListener("click", onClick, true);
		return () => {
			window.removeEventListener("beforeunload", onBeforeUnload);
			document.removeEventListener("click", onClick, true);
		};
	}, [dirty]);
}

/**
 * Count mode: every supply at the location, with steppers for how many are in use
 * and spare there (each size, and refills), set to what's recorded. Save shows
 * what changed, then sets each supply to its count and logs it as Counted.
 * Enter in a count moves to the next one, so a whole shelf goes by keyboard.
 */
export function StockCount({
	stock,
	paths,
	onDirtyChange,
	onDone,
}: {
	stock: LocationStock;
	paths: PlacePath[];
	onDirtyChange: (dirty: boolean) => void;
	onDone: () => void;
}) {
	const unit = useVolumeUnit();
	const rooms = useMemo(() => countRows(stock, paths, unit), [stock, paths, unit]);
	const rows = rooms.flatMap((r) => r.rows);
	const [draft, setDraft] = useState<Draft>({});
	const [reviewing, setReviewing] = useState(false);
	const listRef = useRef<HTMLDivElement>(null);

	const changed = rows.filter((row) => countNote(tally(row, null), tally(row, draft)) !== null);
	const dirty = changed.length > 0;
	useLeaveGuard(dirty);
	useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

	const queryClient = useQueryClient();
	const save = useMutation({
		mutationFn: (input: CountStockInput) => api.post<{ changed: number }>("/api/supplies/count", input),
		onSuccess: () => queryClient.invalidateQueries(),
		onError: (error: unknown) => toast.error(error instanceof ApiError ? error.message : "Something went wrong"),
	});

	const set = (variantId: string, kind: "inUse" | "spare", value: number) =>
		setDraft((d) => ({ ...d, [variantId]: { ...d[variantId], [kind]: Math.max(0, Math.min(999, value)) } }));

	/** Enter moves to the next count, like a spreadsheet; on the last, to Review. */
	function onEnter(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key !== "Enter") return;
		event.preventDefault();
		const inputs = [...(listRef.current?.querySelectorAll<HTMLInputElement>("input[data-count]") ?? [])];
		const next = inputs[inputs.indexOf(event.currentTarget) + (event.shiftKey ? -1 : 1)];
		if (next) {
			next.focus();
			next.select();
		} else if (!event.shiftKey && dirty) setReviewing(true);
	}

	async function submit() {
		try {
			const { changed: n } = await save.mutateAsync({
				locationId: stock.location.id,
				supplies: changed.map((row) => ({
					itemId: row.entry.product.itemId,
					inUseAt: row.inUseAt,
					spareAt: row.spareAt,
					sizes: row.sizes.map((s) => ({
						variantId: s.variant.id,
						...(s.inUse !== null && { inUse: draft[s.variant.id]?.inUse ?? s.inUse }),
						spare: draft[s.variant.id]?.spare ?? s.spare,
					})),
				})),
			});
			toast.success(`Counted ${n} ${n === 1 ? "supply" : "supplies"} at ${stock.location.name}`);
			setReviewing(false);
			setDraft({});
			onDone();
		} catch {
			// The mutation already showed a toast; the count stays to try again.
		}
	}

	const nameOf = (id: string) => paths.find((p) => p.id === id)?.name ?? "";
	const summary = `${changed.length} ${changed.length === 1 ? "supply" : "supplies"} changed`;

	return (
		<div className="flex flex-col gap-6" data-testid="stock-count">
			<p className="text-meta text-muted-foreground max-w-2xl px-1">
				Count what&apos;s here, in use and spare, size by size. Numbers start at what&apos;s recorded; Enter goes to the next one. Saving sets each supply to
				its count and logs it in History.
			</p>
			<div ref={listRef} className="flex flex-col gap-6">
				{rooms.map(({ roomId, rows: list }) => (
					<section key={roomId} aria-label={nameOf(roomId)} className="flex flex-col gap-2">
						{roomId !== stock.location.id && <h3 className="text-label text-muted-foreground px-1 font-semibold">{nameOf(roomId)}</h3>}
						<ul className="flex flex-col gap-2">
							{list.map((row) => (
								<CountCard key={row.entry.product.id} row={row} draft={draft} onSet={set} onEnter={onEnter} />
							))}
						</ul>
					</section>
				))}
			</div>
			{/* The count's own bar: how much changed, and the way to save it. */}
			<div className="bg-background/85 sticky bottom-0 z-10 -mx-1 flex items-center gap-2 border-t px-1 py-3 backdrop-blur-md max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
				<span className="text-label min-w-0 flex-1 truncate tabular-nums" aria-live="polite" data-testid="count-changed">
					{dirty ? summary : "Nothing changed yet"}
				</span>
				{dirty && (
					<Button type="button" variant="ghost" onClick={() => setDraft({})}>
						<RotateCcw /> Reset
					</Button>
				)}
				<Button type="button" disabled={!dirty} onClick={() => setReviewing(true)}>
					Review and save
				</Button>
			</div>

			<Dialog open={reviewing} onOpenChange={setReviewing}>
				<DialogContent className="sm:max-w-md" data-testid="count-review">
					<DialogHeader>
						<DialogTitle>{summary}</DialogTitle>
						<DialogDescription>
							Each is set to what you counted at {stock.location.name}, and History gets a Counted line for it. Nothing is logged as bought or used up.
						</DialogDescription>
					</DialogHeader>
					<ul className="recessed flex max-h-[50dvh] flex-col gap-0.5 overflow-y-auto rounded-xl p-1">
						{changed.map((row) => (
							<li key={row.entry.product.id} className="flex flex-col rounded-[9px] px-3 py-2" data-testid="count-review-line">
								<span className="text-label truncate font-semibold">{row.name}</span>
								<span className="text-meta text-muted-foreground tabular-nums">
									{tallySaid(tally(row, null))} → <span className="text-foreground">{tallySaid(tally(row, draft))}</span>
								</span>
							</li>
						))}
					</ul>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setReviewing(false)}>
							Keep counting
						</Button>
						<Button type="button" onClick={submit} loading={save.isPending}>
							Save count
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}

/** One supply: its photo and name, then a line per size with its steppers. */
function CountCard({
	row,
	draft,
	onSet,
	onEnter,
}: {
	row: CountRow;
	draft: Draft;
	onSet: (variantId: string, kind: "inUse" | "spare", value: number) => void;
	onEnter: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
	const changed = countNote(tally(row, null), tally(row, draft)) !== null;
	const many = row.sizes.length > 1;
	return (
		<li
			className={cn(
				"raised flex flex-col gap-2 rounded-xl p-3 sm:flex-row sm:items-start sm:gap-4",
				changed && "shadow-[var(--shadow-raised),0_0_0_1.5px_var(--brand)]",
			)}
			data-testid="count-row"
			data-name={row.name}
			data-changed={changed || undefined}
		>
			<div className="flex min-w-0 items-center gap-3 sm:w-64 sm:shrink-0 sm:pt-1">
				<Thumb content={bathroomTileContent(row.entry.product)} />
				<span className="flex min-w-0 flex-col">
					<span className="text-label truncate font-semibold">{row.name}</span>
					<span className="text-meta text-muted-foreground truncate">
						{row.detail}
						{row.entry.away > 0 && ` · ${row.entry.away} on a trip`}
					</span>
				</span>
			</div>
			<div className="flex min-w-0 flex-1 flex-col gap-1.5">
				{row.sizes.map((size) => {
					const d = draft[size.variant.id];
					return (
						<div
							key={size.variant.id}
							className="flex flex-wrap items-end gap-x-4 gap-y-1.5 sm:items-center"
							role="group"
							aria-label={`${row.name}, ${size.label}`}
						>
							{many && <span className="text-meta text-muted-foreground w-full truncate sm:w-36 sm:shrink-0">{size.label}</span>}
							{size.inUse !== null && (
								<Stepper
									label="In use"
									name={`${row.name}${many ? `, ${size.label}` : ""}`}
									value={d?.inUse ?? size.inUse}
									was={size.inUse}
									onChange={(v) => onSet(size.variant.id, "inUse", v)}
									onEnter={onEnter}
								/>
							)}
							<Stepper
								label={size.variant.isRefill ? "Refills" : "Spare"}
								name={`${row.name}${many ? `, ${size.label}` : ""}`}
								value={d?.spare ?? size.spare}
								was={size.spare}
								onChange={(v) => onSet(size.variant.id, "spare", v)}
								onEnter={onEnter}
							/>
						</div>
					);
				})}
			</div>
		</li>
	);
}

/** − [n] +: the number types too, and Enter moves on. Shows what it was once changed. */
function Stepper({
	label,
	name,
	value,
	was,
	onChange,
	onEnter,
}: {
	label: string;
	name: string;
	value: number;
	was: number;
	onChange: (value: number) => void;
	onEnter: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
	const moved = value !== was;
	return (
		// On a phone the label sits above its stepper, so two steppers share a line.
		<div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
			<span className="text-meta sm:w-12 sm:shrink-0">
				{label}
				{moved && <span className="text-muted-foreground tabular-nums sm:hidden"> · was {was}</span>}
			</span>
			<div className="recessed flex h-10 items-center rounded-(--control-radius) p-0.5 sm:h-8">
				<Button
					type="button"
					size="icon"
					variant="ghost"
					className="size-9 sm:size-7"
					aria-label={`One fewer ${label.toLowerCase()}: ${name}`}
					disabled={value === 0}
					onClick={() => onChange(value - 1)}
					tabIndex={-1}
				>
					<Minus />
				</Button>
				<input
					type="number"
					inputMode="numeric"
					min={0}
					max={999}
					value={value}
					aria-label={`${label}: ${name}`}
					data-count
					onChange={(e) => onChange(e.target.value === "" ? 0 : Math.trunc(+e.target.value))}
					onFocus={(e) => e.target.select()}
					onKeyDown={onEnter}
					className={cn(
						"text-label w-10 [appearance:textfield] bg-transparent text-center font-semibold tabular-nums outline-none focus-visible:rounded-md focus-visible:shadow-[var(--focus-ring)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
						moved && "text-brand-ink",
					)}
				/>
				<Button
					type="button"
					size="icon"
					variant="ghost"
					className="size-9 sm:size-7"
					aria-label={`One more ${label.toLowerCase()}: ${name}`}
					onClick={() => onChange(value + 1)}
					tabIndex={-1}
				>
					<Plus />
				</Button>
			</div>
			<span className="text-meta text-muted-foreground hidden w-12 tabular-nums sm:inline">{moved ? `was ${was}` : ""}</span>
		</div>
	);
}
