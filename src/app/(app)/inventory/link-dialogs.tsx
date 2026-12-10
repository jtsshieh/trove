"use client";

import { Link2, Paperclip, Unlink } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ItemPickerDialog, pickOptions } from "@/components/item-picker";
import { PlaceSelect } from "@/components/places/place-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { HoldingState } from "@/generated/prisma/enums";
import { anchorOf } from "@/lib/domains/places/anchor";
import { UNPLACED } from "@/lib/domains/supplies/schemas";
import { useAttach, useDetach, useJoinSet, usePutOn, type LinkItem, type Links } from "@/lib/links";
import type { PlacePath } from "@/lib/place-paths";
import type { BoardEntry } from "@/lib/places-board";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants, BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";

import { entryTile } from "./entry-tile";

/**
 * The board's dialogs for things that belong together: attaching (after a drop on
 * a row, or picking a host), detaching to a place, putting a supply on a thing,
 * and moving a whole set together.
 */
export type LinkDialog =
	/** Rows dropped on another row: attach them, or say they go with it instead. */
	| { kind: "attachDrop"; items: BoardEntry[]; host: BoardEntry }
	/** "Attach to…": pick the host. */
	| { kind: "attachPick"; items: BoardEntry[] }
	| { kind: "detach"; item: BoardEntry; host: BoardEntry | null }
	/** "Put one on…": pick the host, then which one. */
	| { kind: "putOnPick"; product: BathroomProductWithVariants; variant: BathroomVariantWithStock }
	| { kind: "putOn"; product: BathroomProductWithVariants; variant: BathroomVariantWithStock; host: BoardEntry };

const nameOf = (
	entry: Pick<BoardEntry, "clothing" | "electronic" | "gear" | "furniture" | "luggage" | "container" | "document" | "bathroomProduct" | "nature" | "variants">,
) => {
	const tile = entryTile(entry);
	return tile.title;
};
const listed = (names: string[]) => (names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** Where a host is, as a place to default a detach to. */
export const hostPlace = (host: BoardEntry | null) => {
	const at = host ? anchorOf(host.holdings) : null;
	return at ? at.placeId : null;
};

export function LinkDialogs({
	dialog,
	onDialog,
	entries,
	links,
	paths,
}: {
	dialog: LinkDialog | null;
	onDialog: (next: LinkDialog | null) => void;
	entries: BoardEntry[];
	links: Links | undefined;
	paths: PlacePath[];
}) {
	const close = () => onDialog(null);
	// Hosts: durable things on the board (attached things never host).
	const hosts = (except: Set<string>) =>
		pickOptions(
			(links?.items ?? []).filter((i) => entries.some((e) => e.id === i.id) && !except.has(i.id)),
			(i) => {
				const entry = entries.find((e) => e.id === i.id);
				const at = entry ? anchorOf(entry.holdings) : null;
				return at ? (at.state === HoldingState.Out ? `Out with ${at.outTo}` : (paths.find((p) => p.id === at.placeId)?.path ?? null)) : "Not placed";
			},
		);
	const attach = useAttach();

	async function attachTo(items: BoardEntry[], host: BoardEntry) {
		try {
			await attach.mutateAsync({ itemIds: items.map((i) => i.id), hostId: host.id });
			toast.success(`Attached ${listed(items.map(nameOf))} to ${nameOf(host)}`);
			close();
		} catch {
			// The mutation already showed a toast.
		}
	}

	return (
		<>
			{dialog?.kind === "attachDrop" && (
				<AttachDropDialog items={dialog.items} host={dialog.host} onAttach={attachTo} pending={attach.isPending} onClose={close} />
			)}
			<ItemPickerDialog
				open={dialog?.kind === "attachPick"}
				onOpenChange={(open) => !open && close()}
				title={dialog?.kind === "attachPick" ? `Attach ${listed(dialog.items.map(nameOf))} to…` : "Attach to…"}
				description="It goes wherever that goes, and leaves the board as its own row."
				options={dialog?.kind === "attachPick" ? hosts(new Set(dialog.items.map((i) => i.id))) : []}
				placeholder="Search for what it goes on…"
				onPick={(id) => {
					const host = entries.find((e) => e.id === id);
					if (dialog?.kind === "attachPick" && host) void attachTo(dialog.items, host);
				}}
			/>
			{dialog?.kind === "detach" && <DetachDialog item={dialog.item} host={dialog.host} onClose={close} />}
			<ItemPickerDialog
				open={dialog?.kind === "putOnPick"}
				onOpenChange={(open) => !open && close()}
				title={dialog?.kind === "putOnPick" ? `Put a ${dialog.product.line || dialog.product.name} on…` : "Put one on…"}
				options={dialog?.kind === "putOnPick" ? hosts(new Set()) : []}
				placeholder="Search for what it goes on…"
				onPick={(id) => {
					const host = entries.find((e) => e.id === id);
					if (dialog?.kind === "putOnPick" && host) onDialog({ kind: "putOn", product: dialog.product, variant: dialog.variant, host });
				}}
			/>
			{dialog?.kind === "putOn" && (
				<PutOnDialog product={dialog.product} variant={dialog.variant} host={dialog.host} links={links} paths={paths} onClose={close} />
			)}
		</>
	);
}

/** A row dropped on another: attach it there, or note they go together and keep it apart. */
function AttachDropDialog({
	items,
	host,
	onAttach,
	pending,
	onClose,
}: {
	items: BoardEntry[];
	host: BoardEntry;
	onAttach: (items: BoardEntry[], host: BoardEntry) => void;
	pending: boolean;
	onClose: () => void;
}) {
	const join = useJoinSet();
	const names = listed(items.map(nameOf));
	const hostName = nameOf(host);
	async function setInstead() {
		try {
			for (const item of items) await join.mutateAsync({ itemId: item.id, withItemId: host.id });
			toast.success(`${names} ${items.length === 1 ? "goes" : "go"} with ${hostName}`, { description: "Each keeps its own place." });
			onClose();
		} catch {
			// The mutation already showed a toast.
		}
	}
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-md" data-testid="attach-drop">
				<DialogHeader>
					<DialogTitle>
						Attach {names} to {hostName}?
					</DialogTitle>
					<DialogDescription>
						Attached, {items.length === 1 ? "it" : "they"} can&apos;t be apart from {hostName}: {items.length === 1 ? "it leaves" : "they leave"} the board and{" "}
						{items.length === 1 ? "goes" : "go"} wherever {hostName} goes. Things that go together but can be apart (a toothbrush and its case) are a set
						instead.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter className="gap-2 sm:justify-between">
					<Button type="button" variant="ghost" onClick={setInstead} loading={join.isPending}>
						<Link2 /> Goes with it instead
					</Button>
					<Button type="button" onClick={() => onAttach(items, host)} loading={pending}>
						<Paperclip /> Attach
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** Detach: where does it go now? The host's place unless told otherwise. */
function DetachDialog({ item, host, onClose }: { item: BoardEntry; host: BoardEntry | null; onClose: () => void }) {
	const [toPlaceId, setToPlaceId] = useState<string | null>(() => hostPlace(host));
	const detach = useDetach();
	const name = nameOf(item);
	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!toPlaceId) return;
		try {
			await detach.mutateAsync({ itemId: item.id, toPlaceId });
			toast.success(`Detached ${name}`);
			onClose();
		} catch {
			// The mutation already showed a toast.
		}
	}
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-sm">
				<form onSubmit={submit} className="flex flex-col gap-4" data-testid="detach-dialog">
					<DialogHeader>
						<DialogTitle>
							Detach {name}
							{host ? ` from ${nameOf(host)}` : ""}
						</DialogTitle>
						<DialogDescription>Where does it go now? It gets a row of its own there.</DialogDescription>
					</DialogHeader>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="detach-to" className="text-meta text-muted-foreground">
							To
						</Label>
						<PlaceSelect id="detach-to" value={toPlaceId} onChange={setToPlaceId} />
					</div>
					<DialogFooter>
						<Button type="submit" disabled={!toPlaceId} loading={detach.isPending}>
							<Unlink /> Detach
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * Put one of a supply on a thing (a screen protector on a phone): which one, the
 * sealed ones by place or one already in use, and whether the one on it now is
 * used up (replaced).
 */
function PutOnDialog({
	product,
	variant,
	host,
	links,
	paths,
	onClose,
}: {
	product: BathroomProductWithVariants;
	variant: BathroomVariantWithStock;
	host: BoardEntry;
	links: Links | undefined;
	paths: PlacePath[];
	onClose: () => void;
}) {
	const pathOf = (id: string) => (id === UNPLACED ? "Not placed" : (paths.find((p) => p.id === id)?.path ?? "A deleted place"));
	const sources = useMemo(
		() =>
			Object.entries(variant.stock.byPlace).flatMap(([placeId, s]) => [
				...(s.inStock > 0
					? [{ key: `InStock:${placeId}`, placeId, state: "InStock" as const, label: `A sealed one at ${pathOf(placeId)}`, count: s.inStock }]
					: []),
				...(s.open > 0 ? [{ key: `Open:${placeId}`, placeId, state: "Open" as const, label: `The one in use at ${pathOf(placeId)}`, count: s.open }] : []),
			]),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[variant, paths],
	);
	// A fresh one from where the host is, else any sealed one, else one in use.
	const near = hostPlace(host);
	const [source, setSource] = useState(
		() => (sources.find((s) => s.state === "InStock" && s.placeId === near) ?? sources.find((s) => s.state === "InStock") ?? sources[0])?.key ?? null,
	);
	const onIt = (links?.units ?? []).filter((u) => u.hostId === host.id && u.itemId === product.itemId);
	const [replace, setReplace] = useState(true);
	const putOn = usePutOn();
	const name = product.line || product.name;
	const hostName = nameOf(host);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const from = sources.find((s) => s.key === source);
		if (!from) return;
		try {
			await putOn.mutateAsync({
				hostId: host.id,
				variantId: variant.id,
				fromPlaceId: from.placeId === UNPLACED ? null : from.placeId,
				fromState: from.state,
				replace: onIt.length > 0 && replace,
			});
			toast.success(`Put a ${name} on ${hostName}`);
			onClose();
		} catch {
			// The mutation already showed a toast.
		}
	}

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={submit} className="flex flex-col gap-4" data-testid="put-on-dialog">
					<DialogHeader>
						<DialogTitle>
							Put a {name} on {hostName}
						</DialogTitle>
						<DialogDescription>It goes with {hostName} from now on, and leaves the stock.</DialogDescription>
					</DialogHeader>
					{sources.length === 0 ? (
						<p className="text-meta text-muted-foreground rounded-xl border border-dashed px-3 py-4 text-center">None on hand. Buy some first.</p>
					) : (
						<div role="radiogroup" aria-label="Which one" className="recessed flex flex-col gap-0.5 rounded-xl p-1">
							{sources.map((s) => (
								<button
									key={s.key}
									type="button"
									role="radio"
									aria-checked={s.key === source}
									onClick={() => setSource(s.key)}
									className={cn(
										"text-label flex min-h-10 items-center justify-between gap-2 rounded-[9px] px-3 text-left outline-none focus-visible:shadow-[var(--focus-ring)]",
										s.key === source ? "pill text-brand-ink font-semibold" : "hover:bg-white/60",
									)}
								>
									<span className="min-w-0 truncate">{s.label}</span>
									{s.state === "InStock" && <span className="text-meta text-muted-foreground font-normal tabular-nums">{s.count}</span>}
								</button>
							))}
						</div>
					)}
					{onIt.length > 0 && (
						<div className="flex items-start gap-2.5">
							<Checkbox id="put-on-replace" checked={replace} onCheckedChange={(c) => setReplace(c === true)} className="mt-0.5" />
							<label htmlFor="put-on-replace" className="flex flex-col gap-0.5">
								<span className="text-sm font-medium">Replace the one on it now</span>
								<span className="text-meta text-muted-foreground">That one is used up.</span>
							</label>
						</div>
					)}
					<DialogFooter>
						<Button type="submit" disabled={!source} loading={putOn.isPending}>
							Put it on
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * Moving some of a set: the others that are elsewhere, ticked, so the whole set
 * goes together unless one is unticked.
 */
export function MoveSetDialog({
	pending,
	onMove,
	onClose,
	busy,
}: {
	pending: { to: PlacePath; members: { entry: BoardEntry; where: string }[] } | null;
	onMove: (members: BoardEntry[]) => Promise<void>;
	onClose: () => void;
	busy: boolean;
}) {
	const [unticked, setUnticked] = useState<Set<string>>(() => new Set());
	if (!pending) return null;
	const members = pending.members;
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) {
					setUnticked(new Set());
					onClose();
				}
			}}
		>
			<DialogContent className="sm:max-w-md" data-testid="move-set">
				<DialogHeader>
					<DialogTitle>Move the whole set?</DialogTitle>
					<DialogDescription>
						{members.length === 1 ? "This goes" : "These go"} with what you&apos;re moving to {pending.to.name}. Untick any that stay.
					</DialogDescription>
				</DialogHeader>
				<ul className="recessed flex flex-col gap-0.5 rounded-xl p-1">
					{members.map(({ entry, where }) => {
						const id = `move-set-${entry.id}`;
						return (
							<li key={entry.id} className="flex min-h-10 items-center gap-2.5 rounded-[9px] px-2.5">
								<Checkbox
									id={id}
									checked={!unticked.has(entry.id)}
									onCheckedChange={(c) => {
										const next = new Set(unticked);
										if (c === true) next.delete(entry.id);
										else next.add(entry.id);
										setUnticked(next);
									}}
								/>
								<label htmlFor={id} className="flex min-w-0 flex-1 flex-col">
									<span className="text-label truncate">{nameOf(entry)}</span>
									<span className="text-meta text-muted-foreground truncate">{where}</span>
								</label>
							</li>
						);
					})}
				</ul>
				<DialogFooter>
					<Button
						type="button"
						loading={busy}
						onClick={async () => {
							await onMove(members.filter((m) => !unticked.has(m.entry.id)).map((m) => m.entry));
							setUnticked(new Set());
						}}
					>
						Move to {pending.to.name}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** A set-mate's name, for the set chip and the apart line. */
export const mateName = (item: LinkItem) => entryTile(item).title;
