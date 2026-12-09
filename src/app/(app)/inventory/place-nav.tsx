"use client";

import {
	ArrowDown,
	ArrowUp,
	ChevronRight,
	CircleDashed,
	CornerLeftUp,
	FolderPlus,
	Smile,
	MoreHorizontal,
	PackageOpen,
	Pencil,
	Plus,
	Trash,
} from "lucide-react";
import { toast } from "sonner";
import { useCallback, useMemo, useState, type FormEvent, type ReactNode, type Ref } from "react";

import { DragSource, DropZone } from "@/components/dnd";
import { FilterChips } from "@/components/filter-chips";
import { Glider, useGlide, useHoverTarget } from "@/components/glider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Place } from "@/generated/prisma/client";
import { rankAfter, rankForNeighbors } from "@/lib/dnd/lexorank";
import type { ItemType, Zone } from "@/lib/dnd/zone";
import { PLACE_ICONS, PlaceIcon } from "@/lib/place-icons";
import { useCreatePlace, useDeletePlace, useEditPlace } from "@/lib/places";
import { cn } from "@/lib/utils";

import { viewKey, type Counts, type View } from "./board-model";
import type { PlacePath } from "@/lib/place-paths";

const ACCEPTS: ItemType[] = ["placeRow", "place"];
const TOP_ACCEPTS: ItemType[] = ["place"];
/** Place drags carry their own zone; nothing drops "into" it. */
const PLACE_SOURCE: Zone = { kind: "place", ownerId: "" };
/** The drop target that lifts a place back out to the top level. */
export const TOP_LEVEL = "__top";
export const placeDragId = (id: string) => `place:${id}`;
export const placeOfDragId = (id: string) => id.replace(/^place:/, "");
/** The drop target in the gap before a place: a place dropped there goes right before it, beside it. */
const gapZone = (beforeId: string): Zone => ({ kind: "place", ownerId: `before:${beforeId}` });
export const beforeOfGap = (ownerId: string) => (ownerId.startsWith("before:") ? ownerId.slice("before:".length) : null);

const pickCurrent = (c: HTMLElement) => c.querySelector('[aria-current="true"]');
const isCurrent = (el: Element) => el.getAttribute("aria-current") === "true";

/**
 * Where the board is looking, as a folder tree of places with every count beside
 * it, so "what's at the dorm vs. at home" reads without clicking. It's also where
 * places are edited: drag an item onto a place to move it there, drag a place onto
 * another to nest it, and use a place's menu to rename it, add a spot inside,
 * reorder or delete it.
 */
export function PlaceRail({
	places,
	paths,
	counts,
	view,
	onView,
	draggingPlace,
}: {
	places: readonly Place[];
	paths: PlacePath[];
	counts: Counts;
	view: View;
	onView: (view: View) => void;
	/** The place being dragged, so its spots fold under it and the drop gaps and "top level" target show. */
	draggingPlace: string | null;
}) {
	const [nav, setNav] = useState<HTMLElement | null>(null);
	const pill = useGlide(nav, pickCurrent);
	const hover = useHoverTarget("[data-nav-item]", isCurrent);
	const hoverBox = useGlide(nav, hover.pick);
	const current = viewKey(view);
	const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
	const [renaming, setRenaming] = useState<string | null>(null);
	// Where a new place is being typed: at the top level (null) or inside a place.
	const [adding, setAdding] = useState<{ parentId: string | null } | null>(null);
	const [deleting, setDeleting] = useState<PlacePath | null>(null);
	const [restocking, setRestocking] = useState<PlacePath | null>(null);
	const [iconFor, setIconFor] = useState<PlacePath | null>(null);

	const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
	const hasKids = useMemo(() => new Set(places.map((p) => p.parentId).filter(Boolean)), [places]);
	// A place hides while any place it sits in is folded.
	const shown = paths.filter((p) => !p.chain.slice(1).some((id) => collapsed.has(id)));
	// The dragged place's spots dim rather than fold away: nothing in the list may
	// reflow mid-drag, or the dragged row (moved by a transform from where it sat)
	// jumps away from the cursor.
	// A new spot's field opens where Enter will put it: after the place's last spot
	// showing (a new spot sorts last), so nothing shifts when it's saved.
	const addingAfter = adding?.parentId ? shown.findLast((p) => p.chain.includes(adding.parentId!))?.id : undefined;
	const movingWith = (p: PlacePath) => !!draggingPlace && p.chain.slice(1).includes(draggingPlace);
	const edit = useEditPlace();

	const siblings = (parentId: string | null) => places.filter((p) => p.parentId === parentId).toSorted((a, b) => a.order.localeCompare(b.order));
	const shift = (id: string, step: -1 | 1) => {
		const place = byId.get(id);
		if (!place) return;
		const list = siblings(place.parentId);
		const at = list.findIndex((p) => p.id === id) + step;
		if (at < 0 || at >= list.length) return;
		const others = list.filter((p) => p.id !== id);
		edit.mutate({ id, input: { order: rankForNeighbors(others.toSpliced(at, 0, place), at, (p) => p.order) } });
	};
	const toggleFold = (id: string) =>
		setCollapsed((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});

	return (
		<nav ref={setNav} aria-label="Places" {...hover.handlers} className="relative flex flex-col gap-0.5">
			{/* Mid-drag the highlights would stay behind at the dragged place's old spot. */}
			<Glider state={draggingPlace ? NO_GLIDE : hoverBox} className="bg-brand/[0.07] rounded-[10px]" />
			<Glider state={draggingPlace ? NO_GLIDE : pill} className="pill rounded-[10px]" />
			{shown.map((p) => {
				const c = counts.at.get(p.id);
				const place = byId.get(p.id);
				const list = place ? siblings(place.parentId) : [];
				const index = list.findIndex((x) => x.id === p.id);
				return (
					<div key={p.id} className={cn("relative transition-opacity", movingWith(p) && "opacity-40")}>
						{draggingPlace && draggingPlace !== p.id && !movingWith(p) && <PlaceGap before={p} />}
						<PlaceNode
							path={p}
							current={current === p.id}
							count={c?.units ?? 0}
							folder={hasKids.has(p.id) ? (collapsed.has(p.id) ? "closed" : "open") : null}
							onFold={() => toggleFold(p.id)}
							onOpen={() => onView({ kind: "place", placeId: p.id })}
							renaming={renaming === p.id}
							onRenamed={() => setRenaming(null)}
							menu={{
								rename: () => setRenaming(p.id),
								addInside: () => {
									setCollapsed((prev) => new Set([...prev].filter((id) => id !== p.id)));
									setAdding({ parentId: p.id });
								},
								up: index > 0 ? () => shift(p.id, -1) : undefined,
								down: index >= 0 && index < list.length - 1 ? () => shift(p.id, 1) : undefined,
								toTop: p.depth > 0 ? () => edit.mutate({ id: p.id, input: { parentId: null, order: rankAfter(siblings(null).at(-1)?.order) } }) : undefined,
								restock: () => setRestocking(p),
								icon: () => setIconFor(p),
								remove: () => setDeleting(p),
							}}
						/>
						{adding?.parentId && addingAfter === p.id && (
							<NewPlaceInput parentId={adding.parentId} depth={(paths.find((x) => x.id === adding.parentId)?.depth ?? 0) + 1} onDone={() => setAdding(null)} />
						)}
					</div>
				);
			})}
			{draggingPlace ? (
				// Takes the New place button's spot, at its height, so nothing below moves.
				<DropZone
					zone={{ kind: "place", ownerId: TOP_LEVEL }}
					accepts={TOP_ACCEPTS}
					className="text-meta text-muted-foreground data-drop-target:text-brand-ink data-drop-target:border-brand data-drop-target:bg-brand/8 flex min-h-9 items-center justify-center rounded-[10px] border border-dashed px-2.5 text-center transition-colors"
				>
					Drop here for the top level
				</DropZone>
			) : adding?.parentId === null ? (
				<NewPlaceInput parentId={null} depth={0} onDone={() => setAdding(null)} />
			) : (
				<button
					type="button"
					onClick={() => setAdding({ parentId: null })}
					// Its icon lines up with the places', past the fold arrows' gutter.
					style={{ paddingLeft: `${10 + TREE_GUTTER}px` }}
					className="text-label text-muted-foreground hover:text-foreground flex min-h-9 items-center gap-2.5 rounded-[10px] pr-2.5 text-left outline-none focus-visible:shadow-[var(--focus-ring)] [&_svg]:size-4"
				>
					<Plus />
					New place
				</button>
			)}
			<div className="my-2 h-px bg-black/[0.06]" />
			<NavItem
				current={current === "unplaced"}
				onClick={() => onView({ kind: "unplaced" })}
				icon={<CircleDashed />}
				label="Not placed"
				gutter
				count={counts.unplaced}
				attention={counts.unplaced > 0}
			/>
			<IconDialog place={iconFor} onClose={() => setIconFor(null)} />
			<RestockDialog place={restocking} places={places} paths={paths} onClose={() => setRestocking(null)} />
			<DeletePlaceDialog
				place={deleting}
				paths={paths}
				counts={counts}
				onClose={() => setDeleting(null)}
				onDeleted={(p) => current === p.id && onView({ kind: "unplaced" })}
			/>
		</nav>
	);
}

interface NodeMenu {
	rename: () => void;
	addInside: () => void;
	up?: () => void;
	down?: () => void;
	toTop?: () => void;
	restock: () => void;
	icon: () => void;
	remove: () => void;
}

/**
 * A thin target between places while one is dragged: drop it here to put it right
 * before this one, at its level. It overlays the seam above the place instead of
 * taking room, so starting a drag doesn't reflow the list.
 */
function PlaceGap({ before }: { before: PlacePath }) {
	return (
		<DropZone zone={gapZone(before.id)} accepts={TOP_ACCEPTS} className="group/gap absolute inset-x-0 -top-1.5 z-10 h-2.5">
			<span
				aria-hidden
				style={{ marginLeft: `${before.depth * 16 + 10 + TREE_GUTTER}px` }}
				className="bg-brand absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 rounded-full opacity-0 transition-opacity group-data-drop-target/gap:opacity-100"
			/>
		</DropZone>
	);
}

/** One place in the tree: a drop target for items and places, draggable itself, with a fold arrow and a menu. */
function PlaceNode({
	path,
	current,
	count,
	sub,
	folder,
	onFold,
	onOpen,
	renaming,
	onRenamed,
	menu,
}: {
	path: PlacePath;
	current: boolean;
	count: number;
	sub?: string;
	folder: "open" | "closed" | null;
	onFold: () => void;
	onOpen: () => void;
	renaming: boolean;
	onRenamed: () => void;
	menu: NodeMenu;
}) {
	// Renaming, it's a plain text field: no drag source around it, which would mark it a disabled button.
	if (renaming)
		return (
			<div data-testid="place-node" data-name={path.name} className="relative">
				<RenameInput path={path} onDone={onRenamed} />
			</div>
		);
	return (
		<DropZone
			zone={{ kind: "place", ownerId: path.id }}
			accepts={ACCEPTS}
			className="rounded-[10px] transition-shadow duration-(--dur-fast) data-drop-target:bg-brand/12 data-drop-target:shadow-[0_0_0_1.5px_var(--brand)]"
		>
			<DragSource id={placeDragId(path.id)} type="place" zone={PLACE_SOURCE} handle>
				{({ ref, handleRef, isDragging }) => (
					<div
						ref={ref}
						data-testid="place-node"
						data-name={path.name}
						// dnd-kit leaves a copy of the dragged row at its old spot, lifted card and all; hide it.
						className={cn("group/node relative data-dnd-placeholder:invisible", isDragging && "z-50 rounded-[10px] bg-card shadow-[var(--shadow-card-hover)]")}
					>
						<NavItem
							ref={handleRef}
							current={current}
							onClick={onOpen}
							icon={<PlaceIcon place={path} hasChildren={!!folder} />}
							label={path.name}
							count={count}
							indent={path.depth}
							gutter
							sub={sub}
							hideCount
						/>
						{folder && (
							<button
								type="button"
								aria-label={folder === "open" ? `Fold ${path.name}` : `Unfold ${path.name}`}
								aria-expanded={folder === "open"}
								onClick={onFold}
								style={{ left: `${path.depth * 16 + 4}px` }}
								className="text-muted-foreground hover:text-foreground absolute top-1/2 z-10 grid size-5 -translate-y-1/2 place-items-center rounded outline-none focus-visible:shadow-[var(--focus-ring)] [&_svg]:size-3.5"
							>
								<ChevronRight className={cn("transition-transform duration-(--dur-fast)", folder === "open" && "rotate-90")} />
							</button>
						)}
						<span className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
							<span
								className={cn(
									"text-label tabular-nums transition-opacity group-focus-within/node:opacity-0 group-hover/node:opacity-0",
									current ? "text-brand-ink/80" : "text-muted-foreground",
									count === 0 && "text-muted-foreground/50",
								)}
							>
								{count}
							</span>
						</span>
						<NodeActions name={path.name} menu={menu} />
					</div>
				)}
			</DragSource>
		</DropZone>
	);
}

function NodeActions({ name, menu }: { name: string; menu: NodeMenu }) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<button
						type="button"
						aria-label={`${name} actions`}
						className="text-muted-foreground hover:text-foreground data-popup-open:opacity-100 absolute top-1/2 right-1.5 z-10 grid size-6 -translate-y-1/2 place-items-center rounded-md opacity-0 outline-none group-focus-within/node:opacity-100 group-hover/node:opacity-100 hover:bg-black/[0.05] focus-visible:shadow-[var(--focus-ring)] [&_svg]:size-4"
					/>
				}
			>
				<MoreHorizontal />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem onClick={menu.rename}>
					<Pencil /> Rename
				</DropdownMenuItem>
				<DropdownMenuItem onClick={menu.addInside}>
					<FolderPlus /> New spot inside
				</DropdownMenuItem>
				<DropdownMenuItem onClick={menu.icon}>
					<Smile /> Icon…
				</DropdownMenuItem>
				<DropdownMenuItem onClick={menu.restock}>
					<PackageOpen /> Restocks from…
				</DropdownMenuItem>
				{(menu.up || menu.down || menu.toTop) && <DropdownMenuSeparator />}
				{menu.up && (
					<DropdownMenuItem onClick={menu.up}>
						<ArrowUp /> Move up
					</DropdownMenuItem>
				)}
				{menu.down && (
					<DropdownMenuItem onClick={menu.down}>
						<ArrowDown /> Move down
					</DropdownMenuItem>
				)}
				{menu.toTop && (
					<DropdownMenuItem onClick={menu.toTop}>
						<CornerLeftUp /> Move to top level
					</DropdownMenuItem>
				)}
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive" onClick={menu.remove}>
					<Trash /> Delete
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** Typing a place's new name in the tree itself; Enter or leaving saves, Escape cancels. */
/** Choosing a place's icon: picking one saves it. */
function IconDialog({ place, onClose }: { place: PlacePath | null; onClose: () => void }) {
	const edit = useEditPlace();
	function choose(icon: string | null) {
		if (!place) return;
		edit.mutate({ id: place.id, input: { icon } }, { onSuccess: onClose });
	}
	return (
		<Dialog open={!!place} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-md" data-testid="place-icon">
				<DialogHeader>
					<DialogTitle>Icon for {place?.name}</DialogTitle>
				</DialogHeader>
				<div className="grid grid-cols-8 gap-1.5">
					{Object.entries(PLACE_ICONS).map(([key, { icon: Icon, label }]) => (
						<button
							key={key}
							type="button"
							aria-label={label}
							title={label}
							aria-pressed={place?.icon === key}
							onClick={() => choose(key)}
							className={cn(
								"text-muted-foreground hover:bg-accent hover:text-foreground grid aspect-square place-items-center rounded-[10px] outline-none focus-visible:shadow-[var(--focus-ring)] [&_svg]:size-5",
								place?.icon === key && "bg-brand/12 text-brand",
							)}
						>
							<Icon />
						</button>
					))}
				</div>
				<DialogFooter>
					<Button variant="ghost" onClick={() => choose(null)} disabled={!place?.icon}>
						Use the default
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function RenameInput({ path, onDone }: { path: PlacePath; onDone: () => void }) {
	const edit = useEditPlace();
	const [name, setName] = useState(path.name);
	const save = () => {
		const trimmed = name.trim();
		if (trimmed && trimmed !== path.name) edit.mutate({ id: path.id, input: { name: trimmed } });
		onDone();
	};
	return (
		<div style={{ paddingLeft: `${4 + path.depth * 16 + TREE_GUTTER}px` }} className="py-0.5 pr-1">
			<Input
				autoFocus
				aria-label={`Rename ${path.name}`}
				value={name}
				onChange={(e) => setName(e.target.value)}
				onBlur={save}
				onFocus={(e) => e.currentTarget.select()}
				onKeyDown={(e) => {
					if (e.key === "Enter") e.currentTarget.blur();
					if (e.key === "Escape") onDone();
				}}
				className="h-8"
			/>
		</div>
	);
}

function NewPlaceInput({ parentId, depth, onDone }: { parentId: string | null; depth: number; onDone: () => void }) {
	const create = useCreatePlace();
	const [name, setName] = useState("");
	const submit = async (event: FormEvent) => {
		event.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) return onDone();
		try {
			await create.mutateAsync({ name: trimmed, parentId });
			onDone();
		} catch {
			// The mutation already showed a toast.
		}
	};
	return (
		<form onSubmit={submit} style={{ paddingLeft: `${4 + depth * 16 + TREE_GUTTER}px` }} className="py-0.5 pr-1">
			<Input
				autoFocus
				aria-label={parentId ? "New spot" : "New place"}
				placeholder={parentId ? "Spot, e.g. Closet" : "Place, e.g. Office"}
				value={name}
				onChange={(e) => setName(e.target.value)}
				onBlur={() => !name.trim() && onDone()}
				onKeyDown={(e) => e.key === "Escape" && onDone()}
				disabled={create.isPending}
				className="h-8"
			/>
		</form>
	);
}

/**
 * Deleting a place takes its spots with it. What was kept there moves to a place
 * the user picks (its parent, by default), or, left blank, shows under Not
 * placed; either way History logs where each thing went.
 */
/**
 * Where a place's supplies are restocked from, when the spares are kept apart
 * from where they're used: the Bathroom from the Storage cabinet. Finishing one
 * brings the next from there once none is stored at the place itself.
 */
function RestockDialog({ place, places, paths, onClose }: { place: PlacePath | null; places: readonly Place[]; paths: PlacePath[]; onClose: () => void }) {
	return (
		<Dialog open={!!place} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-sm">
				{place && <RestockForm key={place.id} place={place} places={places} paths={paths} onClose={onClose} />}
			</DialogContent>
		</Dialog>
	);
}

function RestockForm({ place, places, paths, onClose }: { place: PlacePath; places: readonly Place[]; paths: PlacePath[]; onClose: () => void }) {
	const own = places.find((p) => p.id === place.id)?.restockFromId ?? null;
	// A spot with none of its own restocks where its place does.
	const inherited = own
		? null
		: (place.chain
				.slice(1)
				.map((id) => places.find((p) => p.id === id)?.restockFromId)
				.find(Boolean) ?? null);
	const [from, setFrom] = useState<string | null>(own);
	const edit = useEditPlace();
	const name = (id: string | null) => paths.find((p) => p.id === id)?.path;
	// Not itself or its own spots: those are already where it looks first.
	const options = paths.filter((p) => !p.chain.includes(place.id));

	function save(restockFromId: string | null) {
		edit.mutate(
			{ id: place.id, input: { restockFromId } },
			{
				onSuccess: () => {
					toast.success(restockFromId ? `${place.name} restocks from ${name(restockFromId)}` : `${place.name} no longer restocks from elsewhere`);
					onClose();
				},
			},
		);
	}

	return (
		<form
			onSubmit={(e: FormEvent) => {
				e.preventDefault();
				save(from);
			}}
			className="flex flex-col gap-4"
			data-testid="restock-from"
		>
			<DialogHeader>
				<DialogTitle>{place.name} restocks from</DialogTitle>
				<DialogDescription>
					Where its supplies' spares are kept. When you finish one here and none is stored at {place.name}, the next comes from there.
				</DialogDescription>
			</DialogHeader>
			<Select value={from} onValueChange={(next) => setFrom((next as string | null) ?? null)} items={options.map((p) => ({ value: p.id, label: p.path }))}>
				<SelectTrigger className="w-full" aria-label="Restocks from">
					<SelectValue placeholder="Choose a place" />
				</SelectTrigger>
				<SelectContent>
					{options.map((p) => (
						<SelectItem key={p.id} value={p.id} style={{ paddingLeft: `${8 + p.depth * 16}px` }}>
							{p.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{inherited && <p className="text-meta text-muted-foreground">Now it uses {name(inherited)}, like the place it's in.</p>}
			<DialogFooter>
				{own && (
					<Button type="button" variant="ghost" onClick={() => save(null)} disabled={edit.isPending}>
						Clear
					</Button>
				)}
				<Button type="submit" loading={edit.isPending} disabled={!from || from === own}>
					Save
				</Button>
			</DialogFooter>
		</form>
	);
}

function DeletePlaceDialog({
	place,
	paths,
	counts,
	onClose,
	onDeleted,
}: {
	place: PlacePath | null;
	paths: PlacePath[];
	counts: Counts;
	onClose: () => void;
	onDeleted: (place: PlacePath) => void;
}) {
	// Mounted per place, so each opens with its own default.
	return (
		<Dialog open={!!place} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-sm">
				{place && <DeletePlaceForm key={place.id} place={place} paths={paths} counts={counts} onClose={onClose} onDeleted={onDeleted} />}
			</DialogContent>
		</Dialog>
	);
}

function DeletePlaceForm({
	place,
	paths,
	counts,
	onClose,
	onDeleted,
}: {
	place: PlacePath;
	paths: PlacePath[];
	counts: Counts;
	onClose: () => void;
	onDeleted: (place: PlacePath) => void;
}) {
	const remove = useDeletePlace();
	const spots = paths.filter((p) => p.id !== place.id && p.chain.includes(place.id)).length;
	const units = counts.at.get(place.id)?.units ?? 0;
	const others = paths.filter((p) => !p.chain.includes(place.id));
	const [moveTo, setMoveTo] = useState<string | null>(place.chain[1] ?? null);
	const target = paths.find((p) => p.id === moveTo);
	return (
		<>
			<DialogHeader>
				<DialogTitle>Delete {place.name}?</DialogTitle>
				<DialogDescription>
					{[
						spots ? `Its ${spots === 1 ? "spot goes" : `${spots} spots go`} too.` : null,
						units ? `${units === 1 ? "1 thing is" : `${units} things are`} kept there.` : "Nothing is kept there.",
					]
						.filter(Boolean)
						.join(" ")}
				</DialogDescription>
			</DialogHeader>
			{units > 0 && (
				<div className="flex flex-col gap-1.5">
					<Label className="text-meta text-muted-foreground">Move them to</Label>
					<Select value={moveTo ?? NOWHERE} onValueChange={(v) => setMoveTo(v === NOWHERE ? null : (v as string))}>
						<SelectTrigger className="w-full">
							<SelectValue>{target?.path ?? "Not placed"}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={NOWHERE}>Not placed</SelectItem>
							{others.map((p) => (
								<SelectItem key={p.id} value={p.id}>
									{p.path}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			)}
			<DialogFooter>
				<Button variant="outline" onClick={onClose}>
					Cancel
				</Button>
				<Button
					variant="destructive"
					loading={remove.isPending}
					onClick={async () => {
						try {
							await remove.mutateAsync({ id: place.id, moveTo: units > 0 ? moveTo : null });
							toast.success(`Deleted ${place.name}`, {
								description: units > 0 ? (target ? `Moved what was there to ${target.path}` : "What was there is under Not placed") : undefined,
							});
							onDeleted(place);
							onClose();
						} catch {
							// The mutation already showed a toast.
						}
					}}
				>
					Delete
				</Button>
			</DialogFooter>
		</>
	);
}

/** The Select value for "Not placed". */
const NOWHERE = "__nowhere";

/** A highlight with nothing to cover: it fades out. */
const NO_GLIDE = { box: null, appearing: false };

/** Room on a tree row's left for its fold arrow. */
const TREE_GUTTER = 18;

function NavItem({
	ref,
	current,
	onClick,
	icon,
	label,
	count,
	indent = 0,
	gutter = false,
	sub,
	attention,
	hideCount,
}: {
	ref?: Ref<HTMLButtonElement>;
	current: boolean;
	onClick: () => void;
	icon: ReactNode;
	label: string;
	count: number;
	indent?: number;
	/** A tree row keeps room on its left for the fold arrow, so the arrow sits inside the row. */
	gutter?: boolean;
	sub?: string;
	attention?: boolean;
	/** The tree draws its own count, so it can make way for the menu. */
	hideCount?: boolean;
}) {
	return (
		<button
			ref={ref}
			type="button"
			data-nav-item
			aria-current={current}
			onClick={onClick}
			style={{ paddingLeft: `${10 + indent * 16 + (gutter ? TREE_GUTTER : 0)}px` }}
			className={cn(
				"group relative flex min-h-9 w-full items-center gap-2.5 rounded-[10px] py-1.5 pr-9 text-left outline-none focus-visible:shadow-[var(--focus-ring)]",
				"[&_svg]:size-4 [&_svg]:shrink-0",
				!hideCount && "pr-2.5",
				current ? "text-brand-ink [&_svg]:text-brand" : "text-foreground/85 [&_svg]:text-muted-foreground",
			)}
		>
			<span className="relative inline-flex min-w-0 flex-1 items-center gap-2.5 transition-transform duration-(--dur-fast) group-active:scale-[0.98]">
				{icon}
				<span className="flex min-w-0 flex-col">
					<span className={cn("text-label truncate", current && "font-semibold")}>{label}</span>
					{sub && <span className="text-meta text-muted-foreground truncate">{sub}</span>}
				</span>
			</span>
			{!hideCount && (
				<span
					className={cn(
						"text-label relative tabular-nums",
						attention ? "text-brand-ink font-semibold" : current ? "text-brand-ink/80" : "text-muted-foreground",
						count === 0 && "text-muted-foreground/50",
					)}
				>
					{count}
				</span>
			)}
		</button>
	);
}

/**
 * The same choice on a phone: the top places and Not placed as one row of
 * chips, and a second row of spots when the chosen place has any.
 */
export function PlaceChips({ paths, counts, view, onView }: { paths: PlacePath[]; counts: Counts; view: View; onView: (view: View) => void }) {
	const current = viewKey(view);
	const byId = new Map(paths.map((p) => [p.id, p]));
	const top = view.kind === "place" ? (byId.get(view.placeId)?.topId ?? null) : null;
	const spots = top ? paths.filter((p) => p.topId === top && p.depth > 0) : [];
	const fromKey = useCallback((key: string): View => (key === "unplaced" ? { kind: key } : { kind: "place", placeId: key }), []);

	return (
		<div className="flex flex-col gap-1.5">
			<FilterChips
				label="Place"
				value={top ?? current}
				onValueChange={(key) => onView(fromKey(key))}
				options={[
					...paths.filter((p) => p.depth === 0).map((p) => ({ value: p.id, label: p.name, count: counts.at.get(p.id)?.units ?? 0 })),
					...(counts.unplaced ? [{ value: "unplaced", label: "Not placed", count: counts.unplaced }] : []),
				]}
			/>
			{top && spots.length > 0 && (
				<FilterChips
					label="Spot"
					value={current}
					onValueChange={(key) => onView(fromKey(key))}
					options={[
						{ value: top, label: "All of it" },
						...spots.map((p) => ({ value: p.id, label: p.path.split(" › ").slice(1).join(" › "), count: counts.at.get(p.id)?.units ?? 0 })),
					]}
				/>
			)}
		</div>
	);
}
