"use client";

import { ArrowRightLeft, LogOut, Paperclip, X } from "lucide-react";

import { PlaceIcon } from "@/lib/place-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { POP } from "@/lib/motion";
import { useBulkTransition } from "@/lib/places-board";
import { cn } from "@/lib/utils";

import { checkOutChanges, moveChanges, type Counts, type Row, type SupplyRow, type View } from "./board-model";
import type { PlacePath } from "@/lib/place-paths";

const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"}`;

/**
 * The bar that rises from the bottom once anything is selected: how much is
 * selected, and the changes that make sense here. In a place: move it or check
 * it out. Not placed: place it.
 */
export function BulkBar({
	view,
	rows,
	supplies,
	paths,
	counts,
	onClear,
	onMoveTo,
	onAttach,
}: {
	view: View;
	rows: Row[];
	/** Selected supplies: they move by the board, which may ask which units go. */
	supplies: SupplyRow[];
	paths: PlacePath[];
	counts: Counts;
	onClear: () => void;
	/** The board moves them: it asks about a supply's units, and whether a set moves whole. */
	onMoveTo: (to: PlacePath, reason: string | null) => void;
	/** Attach what's selected to something: pick it. */
	onAttach: () => void;
}) {
	const reduce = useReducedMotion();
	const [dialog, setDialog] = useState<"move" | "checkOut" | null>(null);
	const units = rows.reduce((n, r) => n + r.quantity, 0);

	return (
		<>
			<AnimatePresence>
				{rows.length + supplies.length > 0 && (
					<motion.div
						key="bar"
						role="toolbar"
						aria-label="Selection"
						initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
						animate={{ opacity: 1, y: 0, scale: 1 }}
						exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
						transition={reduce ? { duration: 0.12 } : POP}
						className="glass-strong fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl items-center gap-1.5 rounded-2xl p-1.5 pl-2 sm:inset-x-0"
						data-testid="bulk-bar"
					>
						<Button type="button" variant="ghost" size="icon-sm" onClick={onClear} aria-label="Clear selection">
							<X />
						</Button>
						<p className="text-label min-w-0 flex-1 truncate">
							<span className="font-semibold tabular-nums">{rows.length + supplies.length}</span> selected
							{units !== rows.length && <span className="text-muted-foreground tabular-nums"> · {units} units</span>}
						</p>
						{supplies.length === 0 && (
							<Button type="button" variant="outline" size="sm" onClick={onAttach}>
								<Paperclip /> <span className="max-sm:sr-only">Attach to…</span>
							</Button>
						)}
						{view.kind === "place" && supplies.length === 0 && (
							<Button type="button" variant="outline" size="sm" onClick={() => setDialog("checkOut")}>
								<LogOut /> Check out
							</Button>
						)}
						<Button type="button" size="sm" onClick={() => setDialog("move")}>
							<ArrowRightLeft /> {view.kind === "unplaced" ? "Place" : "Move"}
						</Button>
					</motion.div>
				)}
			</AnimatePresence>
			<MoveDialog
				open={dialog === "move"}
				onOpenChange={(open) => setDialog(open ? "move" : null)}
				view={view}
				rows={rows}
				units={units + supplies.length}
				paths={paths}
				counts={counts}
				onDone={onClear}
				onMoveTo={onMoveTo}
			/>
			<CheckOutDialog open={dialog === "checkOut"} onOpenChange={(open) => setDialog(open ? "checkOut" : null)} rows={rows} units={units} onDone={onClear} />
		</>
	);
}

function MoveDialog({
	open,
	onOpenChange,
	view,
	rows,
	units,
	paths,
	counts,
	onDone,
	onMoveTo,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	view: View;
	rows: Row[];
	units: number;
	paths: PlacePath[];
	counts: Counts;
	onDone: () => void;
	/** The board takes the move from here. */
	onMoveTo?: (to: PlacePath, reason: string | null) => void;
}) {
	const here = view.kind === "place" ? view.placeId : null;
	const [toPlaceId, setToPlaceId] = useState<string | null>(null);
	const [reason, setReason] = useState("");
	const bulk = useBulkTransition();
	const target = paths.find((p) => p.id === toPlaceId) ?? null;
	const changes = target ? moveChanges(rows, target.id, reason.trim() || null) : [];

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (target && onMoveTo) {
			onOpenChange(false);
			setToPlaceId(null);
			setReason("");
			return onMoveTo(target, reason.trim() || null);
		}
		if (!target || changes.length === 0) return;
		try {
			await bulk.mutateAsync({ changes });
			toast.success(`${view.kind === "unplaced" ? "Placed" : "Moved"} ${things(units)} to ${target.name}`);
			onOpenChange(false);
			setToPlaceId(null);
			setReason("");
			onDone();
		} catch {
			// The mutation already showed a toast.
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={submit} className="flex flex-col gap-4" data-testid="bulk-move">
					<DialogHeader>
						<DialogTitle>
							{view.kind === "unplaced" ? "Place" : "Move"} {things(units)}
						</DialogTitle>
					</DialogHeader>
					<div role="radiogroup" aria-label="To" className="recessed flex max-h-72 flex-col gap-0.5 overflow-y-auto rounded-xl p-1">
						{paths.map((p) => {
							const chosen = p.id === toPlaceId;
							return (
								<button
									key={p.id}
									type="button"
									role="radio"
									aria-checked={chosen}
									onClick={() => setToPlaceId(p.id)}
									style={{ paddingLeft: `${10 + p.depth * 16}px` }}
									className={cn(
										"text-label flex min-h-10 items-center gap-2.5 rounded-[9px] pr-3 text-left outline-none focus-visible:shadow-[var(--focus-ring)] [&_svg]:size-4 [&_svg]:shrink-0",
										chosen ? "pill text-brand-ink font-semibold [&_svg]:text-brand" : "hover:bg-white/60 [&_svg]:text-muted-foreground",
									)}
								>
									<PlaceIcon place={p} />
									<span className="min-w-0 flex-1 truncate">{p.name}</span>
									{p.id === here ? (
										<span className="text-meta text-muted-foreground font-normal">Here</span>
									) : (
										<span className="text-meta text-muted-foreground font-normal tabular-nums">{counts.at.get(p.id)?.units ?? 0}</span>
									)}
								</button>
							);
						})}
					</div>
					<Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why (optional), e.g. Moving in for the semester" aria-label="Reason" />
					<DialogFooter>
						<Button type="submit" disabled={!target || (changes.length === 0 && !onMoveTo)} loading={bulk.isPending}>
							{target
								? changes.length === 0 && !onMoveTo
									? `Already at ${target.name}`
									: `${view.kind === "unplaced" ? "Place" : "Move"} to ${target.name}`
								: "Pick a place"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

function CheckOutDialog({
	open,
	onOpenChange,
	rows,
	units,
	onDone,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	rows: Row[];
	units: number;
	onDone: () => void;
}) {
	const [outTo, setOutTo] = useState("");
	const [dueAt, setDueAt] = useState("");
	const [reason, setReason] = useState("");
	const bulk = useBulkTransition();

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const who = outTo.trim();
		if (!who) return;
		try {
			await bulk.mutateAsync({ changes: checkOutChanges(rows, who, dueAt ? new Date(`${dueAt}T12:00:00`) : null, reason.trim() || null) });
			toast.success(`Checked out ${things(units)} to ${who}`);
			onOpenChange(false);
			setOutTo("");
			setDueAt("");
			setReason("");
			onDone();
		} catch {
			// The mutation already showed a toast.
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={submit} className="flex flex-col gap-4" data-testid="bulk-check-out">
					<DialogHeader>
						<DialogTitle>Check out {things(units)}</DialogTitle>
						<DialogDescription>They come back to where they are now.</DialogDescription>
					</DialogHeader>
					<div className="grid grid-cols-[1fr_auto] gap-2">
						<div className="flex flex-col gap-1">
							<Label htmlFor="bulk-out-to" className="text-meta text-muted-foreground">
								Who or what has them
							</Label>
							<Input id="bulk-out-to" value={outTo} onChange={(e) => setOutTo(e.target.value)} placeholder="e.g. Trip to Tokyo" required />
						</div>
						<div className="flex flex-col gap-1">
							<Label htmlFor="bulk-due" className="text-meta text-muted-foreground">
								Back by
							</Label>
							<Input id="bulk-due" type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
						</div>
					</div>
					<Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Note (optional)" aria-label="Note" />
					<DialogFooter>
						<Button type="submit" disabled={!outTo.trim()} loading={bulk.isPending}>
							Check out
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
