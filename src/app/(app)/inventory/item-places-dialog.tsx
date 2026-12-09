"use client";

import { ArrowRightLeft, CircleCheck, LogIn, LogOut, PackagePlus, SearchX } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Holding, Place } from "@/generated/prisma/client";
import { HoldingState } from "@/generated/prisma/enums";
import type { TransitionAction } from "@/lib/domains/places/holding-schemas";
import { describeMovement } from "@/lib/movement-text";
import { useItemHistory, useTransition, type BoardEntry } from "@/lib/places-board";
import { cn } from "@/lib/utils";

import { entryTile } from "./entry-tile";
import { placePaths, type PlacePath } from "@/lib/place-paths";

const STATE_LABEL: Record<HoldingState, string> = { Stored: "Stored", InUse: "In use", Out: "Out" };

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Which change is being made, and to which units (a holding, or the unsorted ones). */
type Pending = { action: TransitionAction; holding: Holding | null } | null;

/**
 * One item's places: where its units are, a way to move, lend, bring back or
 * write off any of them, and its log. Opened from a tile on the board.
 */
export function ItemPlacesDialog({
	entry,
	places,
	open,
	onOpenChange,
}: {
	entry: BoardEntry | null;
	places: Place[];
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const [pending, setPending] = useState<Pending>(null);
	const paths = useMemo(() => placePaths(places), [places]);
	const pathOf = (id: string | null) => paths.find((p) => p.id === id)?.path ?? "A deleted place";
	const tile = entry ? entryTile(entry) : null;

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) setPending(null);
				onOpenChange(next);
			}}
		>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
				<DialogHeader className="gap-1 pr-8">
					<DialogTitle>{tile?.label ?? tile?.title}</DialogTitle>
					{entry && entry.total > 1 && <DialogDescription>{entry.total} in all</DialogDescription>}
				</DialogHeader>

				{entry && (
					<div className="flex flex-col gap-2" data-testid="item-holdings">
						{entry.holdings.map((holding) => (
							<HoldingRow
								key={holding.id}
								entry={entry}
								holding={holding}
								where={pathOf(holding.placeId)}
								pending={pending?.holding?.id === holding.id ? pending.action : null}
								onPick={(action) => setPending(action ? { action, holding } : null)}
								paths={paths}
								onDone={() => setPending(null)}
							/>
						))}
						{entry.unsorted > 0 && (
							<HoldingRow
								entry={entry}
								holding={null}
								where="Not placed yet"
								pending={pending && !pending.holding && pending.action !== "found" ? pending.action : null}
								onPick={(action) => setPending(action ? { action, holding: null } : null)}
								paths={paths}
								onDone={() => setPending(null)}
							/>
						)}
						{entry.holdings.length === 0 && entry.unsorted === 0 && (
							<p className="text-meta text-muted-foreground rounded-xl border border-dashed px-3 py-4 text-center">
								None on hand. They were all used up or went missing.
							</p>
						)}
						{pending?.action === "found" ? (
							<ActionForm entry={entry} holding={null} action="found" paths={paths} onDone={() => setPending(null)} />
						) : (
							<Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setPending({ action: "found", holding: null })}>
								<PackagePlus /> Found more
							</Button>
						)}
					</div>
				)}

				{entry && <History itemId={entry.id} />}
			</DialogContent>
		</Dialog>
	);
}

function HoldingRow({
	entry,
	holding,
	where,
	pending,
	onPick,
	paths,
	onDone,
}: {
	entry: BoardEntry;
	holding: Holding | null;
	where: string;
	pending: TransitionAction | null;
	onPick: (action: TransitionAction | null) => void;
	paths: PlacePath[];
	onDone: () => void;
}) {
	const quantity = holding?.quantity ?? entry.unsorted;
	const out = holding?.state === HoldingState.Out;
	const actions: { action: TransitionAction; label: string; icon: React.ReactNode }[] = out
		? [
				{ action: "checkIn", label: "Check in", icon: <LogIn /> },
				{ action: "missing", label: "Missing", icon: <SearchX /> },
			]
		: [
				{ action: "move", label: holding ? "Move" : "Place", icon: <ArrowRightLeft /> },
				{ action: "checkOut", label: "Check out", icon: <LogOut /> },
				{ action: "usedUp", label: "Used up", icon: <CircleCheck /> },
				{ action: "missing", label: "Missing", icon: <SearchX /> },
			];

	return (
		<div
			className={cn("raised flex flex-col gap-2 rounded-xl p-3", pending && "shadow-[var(--shadow-raised),0_0_0_1.5px_var(--brand)]")}
			data-testid="holding-row"
		>
			<div className="flex items-baseline justify-between gap-3">
				<div className="min-w-0">
					<p className="text-label truncate font-semibold">{out ? holding.outTo : where}</p>
					<p className="text-meta text-muted-foreground truncate">
						{out
							? [`Out from ${where}`, holding.dueAt ? `due ${dateFormat.format(holding.dueAt)}` : null].filter(Boolean).join(" · ")
							: holding
								? `${STATE_LABEL[holding.state]} since ${dateFormat.format(holding.since)}`
								: "Not in any place"}
					</p>
				</div>
				<span className="text-heading tabular-nums">×{quantity}</span>
			</div>
			<div className="flex flex-wrap gap-1.5">
				{actions.map((a) => (
					<Button
						key={a.action}
						type="button"
						size="sm"
						variant={pending === a.action ? "default" : a.action === "usedUp" || a.action === "missing" ? "ghost" : "outline"}
						onClick={() => onPick(pending === a.action ? null : a.action)}
					>
						{a.icon}
						{a.label}
					</Button>
				))}
			</div>
			{pending && <ActionForm entry={entry} holding={holding} action={pending} paths={paths} onDone={onDone} />}
		</div>
	);
}

/** The few fields one change needs: how many, where to, who has it, and why. */
function ActionForm({
	entry,
	holding,
	action,
	paths,
	onDone,
}: {
	entry: BoardEntry;
	holding: Holding | null;
	action: TransitionAction;
	paths: PlacePath[];
	onDone: () => void;
}) {
	const transition = useTransition();
	const max = action === "found" ? 99 : (holding?.quantity ?? entry.unsorted);
	const [quantity, setQuantity] = useState(1);
	// Moves default to somewhere else; check-ins to where it came from; the rest to the first place.
	const [toPlaceId, setToPlaceId] = useState(
		() => (action === "move" && holding ? paths.find((p) => p.id !== holding.placeId)?.id : holding?.placeId) ?? paths[0]?.id ?? "",
	);
	const [toState, setToState] = useState<"Stored" | "InUse">(holding?.state === HoldingState.InUse ? "InUse" : "Stored");
	const [outTo, setOutTo] = useState("");
	const [dueAt, setDueAt] = useState("");
	const [reason, setReason] = useState("");

	const needsPlace = action === "move" || action === "checkIn" || action === "found";
	const needsState = action === "move" || action === "found";
	const amount = Math.min(Math.max(1, quantity), Math.max(1, max));

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const base = { itemId: entry.id, quantity: amount, reason: reason || null };
		const holdingId = holding?.id ?? null;
		try {
			if (action === "move") await transition.mutateAsync({ ...base, action, holdingId, toPlaceId, toState });
			else if (action === "checkOut") await transition.mutateAsync({ ...base, action, holdingId, outTo, dueAt: dueAt ? new Date(`${dueAt}T12:00:00`) : null });
			else if (action === "checkIn" && holdingId) await transition.mutateAsync({ ...base, action, holdingId, toPlaceId });
			else if (action === "usedUp" || action === "missing") await transition.mutateAsync({ ...base, action, holdingId });
			else if (action === "found") await transition.mutateAsync({ ...base, action, toPlaceId, toState });
			onDone();
		} catch {
			// onError toast already shown; keep the form for a retry.
		}
	}

	return (
		<form onSubmit={submit} className="flex flex-col gap-3 border-t pt-3" data-testid="holding-form">
			<div className="grid grid-cols-2 gap-2">
				{max > 1 && (
					<div className="flex flex-col gap-1">
						<Label htmlFor="holding-qty" className="text-meta text-muted-foreground">
							How many
						</Label>
						<Input
							id="holding-qty"
							type="number"
							inputMode="numeric"
							min={1}
							max={max}
							value={quantity}
							onChange={(e) => setQuantity(Number(e.target.value))}
						/>
					</div>
				)}
				{needsPlace && (
					<div className={cn("flex flex-col gap-1", max <= 1 && "col-span-2")}>
						<Label className="text-meta text-muted-foreground">{action === "checkIn" ? "Back to" : "To"}</Label>
						<Select value={toPlaceId} onValueChange={(next) => setToPlaceId(next as string)} items={paths.map((p) => ({ value: p.id, label: p.path }))}>
							<SelectTrigger className="w-full" aria-label="To">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{paths.map((p) => (
									<SelectItem key={p.id} value={p.id}>
										{p.path}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				)}
				{action === "checkOut" && (
					<>
						<div className="col-span-2 flex flex-col gap-1">
							<Label htmlFor="holding-out-to" className="text-meta text-muted-foreground">
								Who or what has it
							</Label>
							<Input id="holding-out-to" value={outTo} onChange={(e) => setOutTo(e.target.value)} placeholder="e.g. Trip to Tokyo, Lent to a friend" required />
						</div>
						<div className="flex flex-col gap-1">
							<Label htmlFor="holding-due" className="text-meta text-muted-foreground">
								Back by
							</Label>
							<Input id="holding-due" type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
						</div>
					</>
				)}
			</div>
			{needsState && (
				<Segmented
					label="State"
					value={toState}
					onValueChange={setToState}
					options={[
						{ value: "Stored", label: "Stored" },
						{ value: "InUse", label: "In use" },
					]}
				/>
			)}
			<Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={REASON_HINT[action]} aria-label="Reason" />
			<Button type="submit" size="sm" loading={transition.isPending} className="self-end">
				{SUBMIT[action]}
			</Button>
		</form>
	);
}

const SUBMIT: Record<TransitionAction, string> = {
	move: "Move",
	checkOut: "Check out",
	checkIn: "Check in",
	usedUp: "Mark used up",
	missing: "Mark missing",
	found: "Add",
};

const REASON_HINT: Record<TransitionAction, string> = {
	move: "Why (optional), e.g. Moving to the dorm",
	checkOut: "Note (optional)",
	checkIn: "Note (optional)",
	usedUp: "What happened (optional), e.g. Broke, Replaced",
	missing: "Note (optional), e.g. Last seen on the trip",
	found: "Where it turned up (optional)",
};

/** The item's log, newest first: "Moved 2 from Home to Dorm · Moving in". */
function History({ itemId }: { itemId: string }) {
	const { data: movements } = useItemHistory(itemId);
	if (!movements?.length) return null;
	return (
		<section aria-labelledby="item-history" className="flex flex-col gap-2 border-t pt-4">
			<h3 id="item-history" className="text-label">
				History
			</h3>
			<ol className="flex flex-col gap-1.5" data-testid="item-history">
				{movements.map((m) => (
					<li key={m.id} className="text-meta flex justify-between gap-3">
						<span className="min-w-0">
							{describeMovement(m)}
							{m.reason && <span className="text-muted-foreground"> · {m.reason}</span>}
						</span>
						<time className="text-muted-foreground shrink-0 tabular-nums" dateTime={m.at.toISOString()}>
							{dateFormat.format(m.at)}
						</time>
					</li>
				))}
			</ol>
		</section>
	);
}
