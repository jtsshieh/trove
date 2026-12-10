"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRightLeft, CircleCheck, LogIn, LogOut, PackagePlus, Paperclip, SearchX, Unlink } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Holding, Place } from "@/generated/prisma/client";
import { HoldingState } from "@/generated/prisma/enums";
import type { TransitionAction } from "@/lib/domains/places/holding-schemas";
import { useVolumeUnit } from "@/components/volume-unit";
import { ItemPickerDialog, pickOptions } from "@/components/item-picker";
import { anchorOf } from "@/lib/domains/places/anchor";
import { linksQueryOptions, useAttach, useTakeOff } from "@/lib/links";
import { boardQueryOptions, useItemHistory, useTransition, type BoardEntry } from "@/lib/places-board";
import { cn } from "@/lib/utils";

import { entryTile } from "./entry-tile";
import { LinkDialogs, type LinkDialog } from "./link-dialogs";
import { eventText } from "./history/history-list";
import { placePaths, type PlacePath } from "@/lib/place-paths";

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
	// What's attached to it, or what it's attached to: from the board, kept fresh.
	const { data: board } = useQuery(boardQueryOptions);
	const { data: links } = useQuery(linksQueryOptions);
	const [linkDialog, setLinkDialog] = useState<LinkDialog | null>(null);
	const [picking, setPicking] = useState(false);
	const attach = useAttach();
	const takeOff = useTakeOff();
	const entries = board?.entries ?? [];
	const live = entry ? ([...entries, ...(board?.attached ?? [])].find((e) => e.id === entry.id) ?? entry) : null;
	const host = live?.attachedToId ? (entries.find((e) => e.id === live.attachedToId) ?? null) : null;
	const parts = live ? (board?.attached ?? []).filter((a) => a.attachedToId === live.id) : [];
	const units = live ? (links?.units ?? []).filter((u) => u.hostId === live.id) : [];
	const nameOfItem = (id: string) => {
		const item = links?.items.find((i) => i.id === id);
		return item ? entryTile(item).title : "A supply";
	};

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

				{live?.attachedToId && (
					<div className="raised flex flex-col gap-2 rounded-xl p-3" data-testid="attached-to">
						<div className="min-w-0">
							<p className="text-label truncate font-semibold">On {host ? entryTile(host).title : "something no longer kept"}</p>
							<p className="text-meta text-muted-foreground truncate">
								{(() => {
									const at = host ? anchorOf(host.holdings) : null;
									return at ? (at.state === HoldingState.Out ? `Out with ${at.outTo}` : `At ${pathOf(at.placeId)}`) : "Not placed";
								})()}{" "}
								· goes wherever it goes
							</p>
						</div>
						<Button type="button" size="sm" variant="outline" className="self-start" onClick={() => setLinkDialog({ kind: "detach", item: live, host })}>
							<Unlink /> Detach…
						</Button>
					</div>
				)}

				{live && !live.attachedToId && (
					<div className="flex flex-col gap-2" data-testid="item-holdings">
						{live.holdings.map((holding) => (
							<HoldingRow
								key={holding.id}
								entry={live}
								holding={holding}
								where={pathOf(holding.placeId)}
								pending={pending?.holding?.id === holding.id ? pending.action : null}
								onPick={(action) => setPending(action ? { action, holding } : null)}
								paths={paths}
								onDone={() => setPending(null)}
							/>
						))}
						{live.unsorted > 0 && (
							<HoldingRow
								entry={live}
								holding={null}
								where="Not placed yet"
								pending={pending && !pending.holding && pending.action !== "found" ? pending.action : null}
								onPick={(action) => setPending(action ? { action, holding: null } : null)}
								paths={paths}
								onDone={() => setPending(null)}
							/>
						)}
						{live.holdings.length === 0 && live.unsorted === 0 && (
							<p className="text-meta text-muted-foreground rounded-xl border border-dashed px-3 py-4 text-center">
								None on hand. They were all used up or went missing.
							</p>
						)}
						{pending?.action === "found" ? (
							<ActionForm entry={live} holding={null} action="found" paths={paths} onDone={() => setPending(null)} />
						) : (
							<Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setPending({ action: "found", holding: null })}>
								<PackagePlus /> Found more
							</Button>
						)}
					</div>
				)}

				{live && !live.attachedToId && (
					<section aria-labelledby="item-attached" className="flex flex-col gap-2 border-t pt-4" data-testid="item-attached">
						<h3 id="item-attached" className="text-label">
							Attached
						</h3>
						{parts.length + units.length > 0 ? (
							<ul className="flex flex-col gap-1">
								{parts.map((part) => (
									<li key={part.id} className="flex items-center justify-between gap-2">
										<span className="text-meta min-w-0 truncate">
											{entryTile(part).title}
											{part.total > 1 && <span className="text-muted-foreground"> ×{part.total}</span>}
										</span>
										<Button type="button" size="xs" variant="ghost" onClick={() => setLinkDialog({ kind: "detach", item: part, host: live })}>
											<Unlink /> Detach
										</Button>
									</li>
								))}
								{units.map((unit) => (
									<li key={unit.id} className="flex items-center justify-between gap-2">
										<span className="text-meta min-w-0 truncate">
											{nameOfItem(unit.itemId)}
											{unit.openedAt && <span className="text-muted-foreground"> · on since {dateFormat.format(unit.openedAt)}</span>}
										</span>
										<Button type="button" size="xs" variant="ghost" onClick={() => takeOff.mutate(unit.id)}>
											<Unlink /> Take off
										</Button>
									</li>
								))}
							</ul>
						) : (
							<p className="text-meta text-muted-foreground">Nothing is attached. Drag a row onto this one on the Board, or attach it here.</p>
						)}
						<div className="flex flex-wrap gap-1.5">
							<Button type="button" size="sm" variant="outline" onClick={() => setPicking(true)}>
								<Paperclip /> Attach something…
							</Button>
							{parts.length + units.length === 0 && (
								<Button type="button" size="sm" variant="ghost" onClick={() => setLinkDialog({ kind: "attachPick", items: [live] })}>
									Attach it to…
								</Button>
							)}
						</div>
					</section>
				)}
				<ItemPickerDialog
					open={picking}
					onOpenChange={setPicking}
					title={`Attach to ${tile?.title ?? "it"}`}
					description="It goes wherever this goes, and leaves the board as its own row."
					options={pickOptions(
						(links?.items ?? []).filter(
							(i) => i.id !== live?.id && entries.some((e) => e.id === i.id && !(board?.attached ?? []).some((a) => a.attachedToId === e.id)),
						),
					)}
					placeholder="Search for what to attach…"
					onPick={(id) => {
						if (!live) return;
						attach.mutate({ itemIds: [id], hostId: live.id }, { onSuccess: () => setPicking(false) });
					}}
				/>
				<LinkDialogs dialog={linkDialog} onDialog={setLinkDialog} entries={entries} links={links} paths={paths} />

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
								? `Here since ${dateFormat.format(holding.since)}`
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
	const [outTo, setOutTo] = useState("");
	const [dueAt, setDueAt] = useState("");
	const [reason, setReason] = useState("");

	const needsPlace = action === "move" || action === "checkIn" || action === "found";
	const amount = Math.min(Math.max(1, quantity), Math.max(1, max));

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const base = { itemId: entry.id, quantity: amount, reason: reason || null };
		const holdingId = holding?.id ?? null;
		try {
			if (action === "move") await transition.mutateAsync({ ...base, action, holdingId, toPlaceId });
			else if (action === "checkOut") await transition.mutateAsync({ ...base, action, holdingId, outTo, dueAt: dueAt ? new Date(`${dueAt}T12:00:00`) : null });
			else if (action === "checkIn" && holdingId) await transition.mutateAsync({ ...base, action, holdingId, toPlaceId });
			else if (action === "usedUp" || action === "missing") await transition.mutateAsync({ ...base, action, holdingId });
			else if (action === "found") await transition.mutateAsync({ ...base, action, toPlaceId });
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
	const { data } = useItemHistory(itemId);
	const unit = useVolumeUnit();
	if (!data?.events.length) return null;
	const { events, items } = data;
	return (
		<section aria-labelledby="item-history" className="flex flex-col gap-2 border-t pt-4">
			<h3 id="item-history" className="text-label">
				History
			</h3>
			<ol className="flex flex-col gap-1.5" data-testid="item-history">
				{events.map((event) => {
					const { what, note } = eventText(event, unit, items, itemId);
					return (
						<li key={`${event.kind}:${event.id}`} className="text-meta flex justify-between gap-3">
							<span className="min-w-0">
								{what}
								{note && <span className="text-muted-foreground"> · {note}</span>}
							</span>
							<time className="text-muted-foreground shrink-0 tabular-nums" dateTime={event.at.toISOString()}>
								{dateFormat.format(event.at)}
							</time>
						</li>
					);
				})}
			</ol>
		</section>
	);
}
