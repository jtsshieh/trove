"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { LogIn, LogOut } from "lucide-react";
import { Suspense, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import type { BathroomUnitWithProduct } from "@/app/(app)/bathroom/_data/api";
import { useCheckInBathroomUnit } from "@/app/(app)/bathroom/_data/mutations";
import { bathroomUnitsQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { ProductGlyph, variantName } from "@/app/(app)/bathroom/_components/stock-ui";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useVolumeUnit } from "@/components/volume-unit";
import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { placePaths } from "@/lib/place-paths";
import { boardQueryOptions, useBulkTransition } from "@/lib/places-board";

import { checkInChanges, groupOut, outRows, startOfToday, type OutGroup, type OutRow } from "../board-model";
import { ItemPlacesDialog } from "../item-places-dialog";
import { Chip, Thumb } from "../place-row";
import { entryTile } from "../entry-tile";

const dueFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"}`;

export function OutContent() {
	return (
		<Suspense fallback={<OutSkeleton />}>
			<OutList />
		</Suspense>
	);
}

/** Bathroom stock that went on a trip, by trip: units of one size go together. */
interface TripGroup {
	tripId: string;
	name: string;
	due: Date;
	overdue: boolean;
	lines: { key: string; units: BathroomUnitWithProduct[] }[];
}

function tripGroups(units: BathroomUnitWithProduct[]): TripGroup[] {
	const today = startOfToday();
	const byTrip = new Map<string, TripGroup>();
	for (const unit of units) {
		if (!unit.tripId || !unit.trip || unit.state !== "InUse") continue;
		const group = byTrip.get(unit.tripId) ?? { tripId: unit.tripId, name: unit.trip.name, due: unit.trip.end, overdue: unit.trip.end < today, lines: [] };
		const line = group.lines.find((l) => l.key === unit.variantId);
		if (line) line.units.push(unit);
		else group.lines.push({ key: unit.variantId, units: [unit] });
		byTrip.set(unit.tripId, group);
	}
	return [...byTrip.values()].sort((a, b) => a.due.getTime() - b.due.getTime());
}

/**
 * Everything that's checked out or lent, by who or what has it, the soonest due
 * first: how many, when it's due back (and how late), where it goes back to, and
 * a check-in for one lending or a whole group. Open a row for the item's places
 * and log. Bathroom stock packed for a trip follows, by trip.
 */
function OutList() {
	const { data: board } = useSuspenseQuery(boardQueryOptions);
	const { data: units } = useSuspenseQuery(bathroomUnitsQueryOptions);
	const paths = useMemo(() => placePaths(board.places), [board.places]);
	const rows = useMemo(() => outRows(board.entries, paths), [board.entries, paths]);
	const groups = useMemo(() => groupOut(rows), [rows]);
	const trips = useMemo(() => tripGroups(units), [units]);
	const [openId, setOpenId] = useState<string | null>(null);
	const [dialogOpen, setDialogOpen] = useState(false);

	const out = rows.reduce((n, r) => n + r.quantity, 0) + trips.reduce((n, t) => n + t.lines.reduce((m, l) => m + l.units.length, 0), 0);
	const late = rows.filter((r) => r.overdue).reduce((n, r) => n + r.quantity, 0);
	const openEntry = board.entries.find((e) => e.id === openId) ?? null;

	if (out === 0)
		return (
			<div className="animate-rise flex flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-[color-mix(in_oklch,var(--brand)_30%,transparent)] px-6 py-16 text-center">
				<span className="app-glyph text-brand mb-1 inline-flex size-12 items-center justify-center rounded-[14px] [&_svg]:size-6">
					<LogOut />
				</span>
				<p className="text-heading">Nothing’s out</p>
				<p className="text-meta text-muted-foreground max-w-xs">Check things out from a place on the board to lend them or take them on a trip.</p>
			</div>
		);

	return (
		<div className="flex flex-col gap-7 pb-12">
			<HeaderMeta>{[`${things(out)} out`, late ? `${late} late` : null].filter(Boolean).join(" · ")}</HeaderMeta>
			<ItemPlacesDialog entry={openEntry} places={board.places} open={dialogOpen} onOpenChange={setDialogOpen} />
			{groups.map((group) => (
				<HoldingGroup
					key={group.key}
					group={group}
					onOpen={(row) => {
						setOpenId(row.entry.id);
						setDialogOpen(true);
					}}
				/>
			))}
			{trips.map((trip) => (
				<TripStockGroup key={trip.tripId} trip={trip} />
			))}
		</div>
	);
}

function GroupHeading({
	id,
	label,
	count,
	due,
	overdue,
	action,
}: {
	id: string;
	label: string;
	count: number;
	due: Date | null;
	overdue: boolean;
	action: ReactNode;
}) {
	return (
		<div className="mb-2 flex min-h-7 items-center gap-2 px-1">
			<h2 id={id} className="text-heading truncate">
				{label}
			</h2>
			<span className="text-meta text-muted-foreground tabular-nums">{count}</span>
			{overdue ? <Chip tone="late">Overdue</Chip> : due ? <Chip tone="muted">Due {dueFormat.format(due)}</Chip> : null}
			<span className="ml-auto">{action}</span>
		</div>
	);
}

const LIST = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-2";
const LINE = "raised flex h-14 min-w-0 items-center gap-2.5 rounded-xl pr-2 pl-2.5";

function HoldingGroup({ group, onOpen }: { group: OutGroup; onOpen: (row: OutRow) => void }) {
	const bulk = useBulkTransition();
	const units = group.rows.reduce((n, r) => n + r.quantity, 0);
	const id = `out-${group.key.replace(/\W+/g, "-")}`;

	async function checkIn(rows: OutRow[]) {
		try {
			await bulk.mutateAsync({ changes: checkInChanges(rows) });
			const n = rows.reduce((sum, r) => sum + r.quantity, 0);
			toast.success(rows.length === 1 ? `Checked in ${rows[0].title}` : `Checked in ${things(n)}`);
		} catch {
			// The mutation already showed a toast.
		}
	}

	return (
		<section aria-labelledby={id}>
			<GroupHeading
				id={id}
				label={group.label}
				count={units}
				due={group.due}
				overdue={group.overdue}
				action={
					group.rows.length > 1 && (
						<Button type="button" variant="ghost" size="xs" className="text-muted-foreground" onClick={() => checkIn(group.rows)} disabled={bulk.isPending}>
							Check in all
						</Button>
					)
				}
			/>
			<div className={LIST}>
				{group.rows.map((row) => (
					<OutLine key={row.key} row={row} onOpen={() => onOpen(row)} onCheckIn={() => checkIn([row])} busy={bulk.isPending} />
				))}
			</div>
		</section>
	);
}

function OutLine({ row, onOpen, onCheckIn, busy }: { row: OutRow; onOpen: () => void; onCheckIn: () => void; busy: boolean }) {
	const tile = entryTile(row.entry);
	return (
		<div data-testid="out-row" className={`${LINE} hover-hover:hover:shadow-[var(--shadow-raised-hover)] relative`}>
			<button
				type="button"
				onClick={onOpen}
				aria-label={`Open ${row.label}`}
				className="absolute inset-0 rounded-xl outline-none focus-visible:shadow-[var(--focus-ring)]"
			/>
			<Thumb content={tile} />
			<span className="pointer-events-none flex min-w-0 flex-1 flex-col">
				<span className="text-label truncate font-semibold">{tile.title}</span>
				<span className="text-meta text-muted-foreground truncate">{row.home ? `Goes back to ${row.home}` : tile.subtitle}</span>
			</span>
			<span className="pointer-events-none flex shrink-0 items-center gap-1.5">
				{row.overdue ? (
					<Chip tone="late">{row.daysLate === 1 ? "1 day late" : `${row.daysLate} days late`}</Chip>
				) : row.due ? (
					<Chip tone="muted">Due {dueFormat.format(row.due)}</Chip>
				) : null}
				{row.quantity > 1 && <span className="text-label text-muted-foreground tabular-nums">×{row.quantity}</span>}
			</span>
			<Button type="button" size="sm" variant="outline" className="relative" onClick={onCheckIn} disabled={busy} aria-label={`Check in ${row.label}`}>
				<LogIn />
				<span className="max-sm:sr-only">Check in</span>
			</Button>
		</div>
	);
}

function TripStockGroup({ trip }: { trip: TripGroup }) {
	const checkIn = useCheckInBathroomUnit();
	const volumeUnit = useVolumeUnit();
	const id = `out-trip-${trip.tripId}`;
	const count = trip.lines.reduce((n, l) => n + l.units.length, 0);

	// Each unit is its own record; bring them all back one after another.
	async function bringBack(units: BathroomUnitWithProduct[]) {
		try {
			for (const unit of units) await checkIn.mutateAsync(unit.id);
			toast.success(units.length === 1 ? "Returned to stock" : `Returned ${units.length} to stock`);
		} catch {
			// The mutation already showed a toast.
		}
	}

	return (
		<section aria-labelledby={id}>
			<GroupHeading
				id={id}
				label={trip.name}
				count={count}
				due={trip.due}
				overdue={trip.overdue}
				action={
					trip.lines.length > 1 && (
						<Button
							type="button"
							variant="ghost"
							size="xs"
							className="text-muted-foreground"
							onClick={() => bringBack(trip.lines.flatMap((l) => l.units))}
							disabled={checkIn.isPending}
						>
							Check in all
						</Button>
					)
				}
			/>
			<div className={LIST}>
				{trip.lines.map(({ key, units }) => {
					const { variant } = units[0];
					const name = generateBathroomName(variant.product);
					const { label, volume } = variantName(variant, variant.product.sizeUnit ?? volumeUnit);
					return (
						<div key={key} data-testid="out-trip-row" className={LINE}>
							<ProductGlyph nature={variant.product.nature} name={name} className="size-10 rounded-lg" />
							<span className="flex min-w-0 flex-1 flex-col">
								<span className="text-label truncate font-semibold">{name}</span>
								<span className="text-meta text-muted-foreground truncate">{[label, volume, "Bathroom stock"].filter(Boolean).join(" · ")}</span>
							</span>
							{units.length > 1 && <span className="text-label text-muted-foreground tabular-nums">×{units.length}</span>}
							<Button type="button" size="sm" variant="outline" onClick={() => bringBack(units)} disabled={checkIn.isPending} aria-label={`Check in ${name}`}>
								<LogIn />
								<span className="max-sm:sr-only">Check in</span>
							</Button>
						</div>
					);
				})}
			</div>
		</section>
	);
}

export function OutSkeleton() {
	return (
		<div aria-hidden className="flex flex-col gap-3">
			<Skeleton className="h-7 w-48" />
			<div className={LIST}>
				{Array.from({ length: 4 }).map((_, i) => (
					<Skeleton key={i} className="h-14 w-full rounded-xl" />
				))}
			</div>
		</div>
	);
}
