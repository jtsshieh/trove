"use client";

import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ChevronRight, CircleDashed, FolderTree, MapPin, Search, X } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { HeaderMeta } from "@/components/app-shell/header-slots";
import { DragBoard, type DragEndEvent, type DragStartEvent } from "@/components/dnd";
import { FilterChips } from "@/components/filter-chips";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getApp } from "@/lib/apps";
import { rankAfter, rankForNeighbors } from "@/lib/dnd/lexorank";
import { isItemData, isZoneData } from "@/lib/dnd/zone";
import { fitNames } from "@/lib/electronic-tile";
import type { Place } from "@/generated/prisma/client";
import { HoldingState } from "@/generated/prisma/enums";
import { anchorOf } from "@/lib/domains/places/anchor";
import { linksQueryOptions, setMates, useTakeOff } from "@/lib/links";
import { useEditPlace } from "@/lib/places";
import { boardQueryOptions, useBulkTransition, type BoardEntry } from "@/lib/places-board";
import { LINKED_ITEM_PARAM, ringCard } from "@/lib/use-linked-item";

import { useVolumeUnit } from "@/components/volume-unit";

import { variantName } from "@/app/(app)/bathroom/_components/stock-ui";
import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { UNPLACED } from "@/lib/domains/supplies/schemas";

import {
	countBoard,
	dropChanges,
	groupRows,
	moveChanges,
	sectionOf,
	partMoves,
	restockOf,
	rowsFor,
	suppliesFor,
	supplyDropIsClear,
	supplyParts,
	supplyTitle,
	viewKey,
	type Group,
	type Row,
	type SizeName,
	type SupplyRow,
	type View,
} from "./board-model";
import { PlaceIcon } from "@/lib/place-icons";
import type { PlacePath } from "@/lib/place-paths";
import { BulkBar } from "./bulk-actions";
import { ItemPlacesDialog } from "./item-places-dialog";
import { beforeOfGap, PlaceChips, PlaceRail, placeOfDragId, TOP_LEVEL } from "./place-nav";
import { placePaths } from "@/lib/place-paths";
import { PlaceRow, type RowPart, type RowSet } from "./place-row";
import { LinkDialogs, MoveSetDialog, mateName, type LinkDialog } from "./link-dialogs";
import { entryTile } from "./entry-tile";
import { SuppliesGroup, supplyDragId, useMoveSupplies } from "./supplies";
import { MoveSuppliesDialog, type PendingMove } from "./move-supplies-dialog";

const ALL = "all";
/** The filter chip for consumables and towels, which aren't a section's items but its stock. */
const SUPPLIES = "Supplies";
const NESTED_KEY = "inventory.places.scope";

const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"}`;
const monthYear = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" });

/**
 * The Inventory board. On the left, every place with how much is there (spots
 * under their place) and what has no place yet. On the right, the chosen view as
 * compact rows by section, with search and filters. Select rows (Shift-click for
 * a run) to move or check out many at once; what's out has its own tab.
 */
export function PlacesBoard() {
	const { data: board } = useSuspenseQuery(boardQueryOptions);
	const { data: products } = useSuspenseQuery(suppliesQueryOptions);
	const { places, entries, attached } = board;
	const { data: links } = useQuery(linksQueryOptions);
	const [linkDialog, setLinkDialog] = useState<LinkDialog | null>(null);
	const takeOff = useTakeOff();
	const paths = useMemo(() => placePaths(places), [places]);
	const counts = useMemo(() => {
		const board = countBoard(entries, paths, attached);
		// Supplies count like items: where they're kept, in use or not, and those with
		// no place yet send you to Not placed so they get one. A consumable on a trip
		// counts nowhere, like an item that's out.
		const chainOf = new Map(paths.map((p) => [p.id, p.chain]));
		for (const product of products) {
			if (product.nature === "Durable" || product.archivedAt) continue;
			const consumable = product.nature === "Consumable";
			for (const v of product.variants)
				for (const [id, s] of Object.entries(v.stock.byPlace)) {
					board.total += s.onHand;
					if (id === UNPLACED) {
						board.unplaced += s.onHand;
						continue;
					}
					for (const at of chainOf.get(id) ?? []) {
						board.at.get(at)!.units += consumable ? s.onHand - s.inUse : s.onHand;
					}
				}
		}
		return board;
	}, [entries, attached, paths, products]);
	const volumeUnit = useVolumeUnit();
	const sizeName = useCallback<SizeName>((variant, product) => variantName(variant, product.sizeUnit ?? volumeUnit), [volumeUnit]);

	// Other tabs link straight to a place (Stock's "Home 2 stored"), and Find to one item in it.
	const params = useSearchParams();
	const linked = params.get("place");
	const linkedItem = params.get(LINKED_ITEM_PARAM);
	const [view, setViewState] = useState<View>(() => {
		if (linked === "unplaced") return { kind: "unplaced" };
		const first = paths.find((p) => p.id === linked) ?? paths[0];
		return first ? { kind: "place", placeId: first.id } : { kind: "unplaced" };
	});
	const [query, setQuery] = useState("");
	const [section, setSection] = useState(ALL);
	const [selected, setSelected] = useState<Set<string>>(() => new Set());
	const [anchor, setAnchor] = useState<string | null>(null);
	const [openId, setOpenId] = useState<string | null>(null);
	const [dialogOpen, setDialogOpen] = useState(false);
	const [treeOpen, setTreeOpen] = useState(false);
	// Whether a place's view takes in its spots or shows only what's kept in the place
	// itself. A preference, so it stays put across places and visits.
	const [nested, setNestedState] = useState(true);
	useEffect(() => setNestedState(localStorage.getItem(NESTED_KEY) !== "here"), []);
	const setNested = useCallback((next: boolean) => {
		setNestedState(next);
		setSelected(new Set());
		setAnchor(null);
		localStorage.setItem(NESTED_KEY, next ? "all" : "here");
	}, []);
	const spotsOfView = view.kind === "place" ? paths.filter((p) => p.chain[1] === view.placeId) : [];

	const setView = useCallback((next: View) => {
		setViewState(next);
		setSelected(new Set());
		setAnchor(null);
		setSection(ALL);
	}, []);

	const rows = useMemo(() => rowsFor(view, entries, paths, nested), [view, entries, paths, nested]);
	// Ring the linked item once its row is drawn, then drop it from the address so a reload doesn't.
	const router = useRouter();
	const pathname = usePathname();
	useEffect(() => {
		if (!linkedItem) return;
		const frame = requestAnimationFrame(() => {
			ringCard(linkedItem);
			const rest = new URLSearchParams(params);
			rest.delete(LINKED_ITEM_PARAM);
			router.replace(`${pathname}${rest.size ? `?${rest}` : ""}` as Route, { scroll: false });
		});
		return () => cancelAnimationFrame(frame);
	}, [linkedItem, params, pathname, router]);
	const needle = query.trim().toLowerCase();
	const searched = useMemo(() => rows.filter((r) => !needle || needle.split(/\s+/).every((word) => r.haystack.includes(word))), [rows, needle]);
	const allGroups = useMemo(() => groupRows(searched), [searched]);
	const groups = section === ALL ? allGroups : allGroups.filter((g) => g.key === section);
	const visible = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
	const allSupplies = useMemo(
		() => suppliesFor(view.kind === "place" ? view.placeId : null, products, paths, sizeName, nested),
		[view, products, paths, sizeName, nested],
	);
	const searchedSupplies = allSupplies.filter((r) => !needle || needle.split(/\s+/).every((word) => r.haystack.includes(word)));
	const supplies = section === ALL || section === SUPPLIES ? searchedSupplies : [];
	const supplyUnits = (list: typeof allSupplies) => list.reduce((n, r) => n + r.inUse + r.stored + r.away + r.refills, 0);
	const moveSupplies = useMoveSupplies();
	// A drop that needs asking what it means: which of a supply's units go.
	const [pending, setPending] = useState<PendingMove | null>(null);

	// What's selected stays selected through a search, so two searches can build one move.
	// Supplies sit in the same selection, by their drag id.
	const chosen = useMemo(() => rows.filter((r) => selected.has(r.key)), [rows, selected]);
	const chosenSupplies = useMemo(() => allSupplies.filter((r) => selected.has(supplyDragId(r.variant.id))), [allSupplies, selected]);
	const toggleKey = (key: string) => {
		const next = new Set(selected);
		if (!next.delete(key)) next.add(key);
		setSelected(next);
	};
	const toggleSupplies = () => {
		const next = new Set(selected);
		const keys = supplies.map((r) => supplyDragId(r.variant.id));
		const all = keys.every((k) => next.has(k));
		for (const k of keys) {
			if (all) next.delete(k);
			else next.add(k);
		}
		setSelected(next);
	};
	const clear = useCallback(() => {
		setSelected(new Set());
		setAnchor(null);
	}, []);

	useEffect(() => {
		if (selected.size === 0) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !document.querySelector("[role=dialog]")) clear();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [selected.size, clear]);

	const toggle = (row: Row, shiftKey: boolean) => {
		const next = new Set(selected);
		const from = anchor ? visible.findIndex((r) => r.key === anchor) : -1;
		const to = visible.findIndex((r) => r.key === row.key);
		if (shiftKey && from >= 0 && to >= 0) {
			const on = !selected.has(row.key);
			for (const r of visible.slice(Math.min(from, to), Math.max(from, to) + 1)) {
				if (on) next.add(r.key);
				else next.delete(r.key);
			}
		} else if (next.has(row.key)) next.delete(row.key);
		else next.add(row.key);
		setSelected(next);
		setAnchor(row.key);
	};

	const toggleGroup = (group: Group) => {
		const next = new Set(selected);
		const all = group.rows.every((r) => next.has(r.key));
		for (const r of group.rows) {
			if (all) next.delete(r.key);
			else next.add(r.key);
		}
		setSelected(next);
	};

	// A row dropped on a place moves there, and a selected row brings the whole selection.
	const bulk = useBulkTransition();
	const editPlace = useEditPlace();
	// The place being dragged: its spots fold away under it, and the gaps to drop it in show.
	const [draggingPlace, setDraggingPlace] = useState<string | null>(null);
	const onDragStart = useCallback((event: DragStartEvent) => {
		const { source } = event.operation;
		setDraggingPlace(source && isItemData(source.data) && source.data.type === "place" ? placeOfDragId(String(source.id)) : null);
	}, []);

	// A place dropped on another goes inside it, at the end; on the top-level target,
	// back out; in the gap before a place, right there, beside it. Its spots come along.
	const dropPlace = (movingId: string, intoId: string) => {
		const beforeId = beforeOfGap(intoId);
		if (beforeId) return placeBefore(movingId, beforeId);
		const parentId = intoId === TOP_LEVEL ? null : intoId;
		const moving = places.find((p) => p.id === movingId);
		if (!moving || moving.parentId === parentId || movingId === parentId) return;
		if (parentId && paths.find((p) => p.id === parentId)?.chain.includes(movingId)) return void toast.error("A place can't go inside its own spot");
		const last = places
			.filter((p) => p.parentId === parentId && p.id !== movingId)
			.toSorted((a, b) => a.order.localeCompare(b.order))
			.at(-1);
		const into = parentId ? paths.find((p) => p.id === parentId) : null;
		editPlace.mutate(
			{ id: movingId, input: { parentId, order: rankAfter(last?.order) } },
			{ onSuccess: () => toast.success(into ? `${moving.name} is now inside ${into.path}` : `${moving.name} is now a top-level place`) },
		);
	};

	const placeBefore = (movingId: string, beforeId: string) => {
		const moving = places.find((p) => p.id === movingId);
		const before = places.find((p) => p.id === beforeId);
		if (!moving || !before || movingId === beforeId) return;
		if (paths.find((p) => p.id === beforeId)?.chain.includes(movingId)) return void toast.error("A place can't go inside its own spot");
		const list = places.filter((p) => p.parentId === before.parentId && p.id !== movingId).toSorted((a, b) => a.order.localeCompare(b.order));
		const at = list.findIndex((p) => p.id === beforeId);
		// Already right before it: nothing to do.
		if (moving.parentId === before.parentId && moving.order < before.order && (at === 0 || moving.order > list[at - 1].order)) return;
		editPlace.mutate({ id: movingId, input: { parentId: before.parentId, order: rankForNeighbors(list.toSpliced(at, 0, moving), at, (p) => p.order) } });
	};

	const onDragEnd = useCallback(
		async (event: DragEndEvent) => {
			setDraggingPlace(null);
			const { source, target } = event.operation;
			if (event.canceled || !source || !target || !isZoneData(target.data)) return;
			if (target.data.zone.kind === "itemRow") return dropOnRow(String(source.id), target.data.zone.ownerId);
			if (target.data.zone.kind !== "place") return;
			if (isItemData(source.data) && source.data.type === "place") return dropPlace(placeOfDragId(String(source.id)), target.data.zone.ownerId);
			const to = paths.find((p) => p.id === target.data.zone.ownerId);
			if (!to) return;
			// A selected row brings the whole selection, supplies and things alike.
			const id = String(source.id);
			const supply = allSupplies.find((r) => supplyDragId(r.variant.id) === id);
			const row = rows.find((r) => r.key === id);
			if (!supply && !row) return;
			const inSelection = selected.has(id);
			await moveTo(inSelection ? chosen : row ? [row] : [], inSelection ? chosenSupplies : supply ? [supply] : [], to, inSelection);
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[rows, paths, places, selected, chosen, chosenSupplies, bulk, clear, allSupplies, moveSupplies, links],
	);

	/**
	 * A row dropped on another row: attach it (and the rest of the selection) there,
	 * asking first. A supply dropped on a row puts one on it.
	 */
	function dropOnRow(id: string, hostId: string) {
		const host = entries.find((e) => e.id === hostId);
		if (!host || id === hostId) return;
		const supply = allSupplies.find((r) => supplyDragId(r.variant.id) === id);
		if (supply) {
			if (supply.product.nature !== "Consumable" || supply.variant.isRefill) return void toast.error("Only a consumable goes on something");
			return setLinkDialog({ kind: "putOn", product: supply.product, variant: supply.variant, host });
		}
		const row = rows.find((r) => r.key === id);
		if (!row) return;
		const items = (selected.has(id) ? chosen : [row]).map((r) => r.entry).filter((e) => e.id !== hostId);
		if (items.length) setLinkDialog({ kind: "attachDrop", items, host });
	}

	/**
	 * Moving things and supplies to a place, asking first when a supply's part is
	 * unclear, and when what moves is in a set whose other members are elsewhere.
	 * A drag brings checked-out units back (`dropChanges`); the bulk Move moves them
	 * with a reason (`moveChanges`).
	 */
	async function moveTo(
		movingRows: Row[],
		movingSupplies: SupplyRow[],
		to: PlacePath,
		fromSelection: boolean,
		opts: { reason?: string | null; bySet?: boolean } = {},
	) {
		const members = opts.bySet ? [] : setMembersElsewhere(movingRows, to.id);
		if (members.length) return void setSetPrompt({ rows: movingRows, supplies: movingSupplies, to, fromSelection, reason: opts.reason, members });
		const parts = movingSupplies.map((s) => supplyParts(s, to.id, paths));
		// Something unclear (the one in use, or more than one kind of a supply): ask.
		if (parts.some((p) => !supplyDropIsClear(p))) return void setPending({ rows: movingRows, supplies: movingSupplies, to });
		const changes = opts.reason !== undefined ? moveChanges(movingRows, to.id, opts.reason) : dropChanges(movingRows, to.id);
		const moves = parts.flat().flatMap((p) => partMoves(p));
		if (changes.length === 0 && moves.length === 0) return void toast(`Already at ${to.name}`);
		const units = movingRows.reduce((n, r) => n + r.quantity, 0) + moves.reduce((n, m) => n + m.count, 0);
		try {
			if (changes.length) await bulk.mutateAsync({ changes });
			if (moves.length) await moveSupplies.run(moves, to.id);
			const one = movingRows.length + movingSupplies.length === 1;
			toast.success(
				`${view.kind === "unplaced" ? "Placed" : "Moved"} ${one ? (movingRows[0]?.title ?? supplyTitle(movingSupplies[0].product)) : things(units)} to ${to.path}`,
			);
			if (fromSelection) clear();
		} catch {
			// The mutation already showed a toast.
		}
	}

	// A set's other members, by item: kept ones only.
	const linkOf = useMemo(() => new Map((links?.items ?? []).map((i) => [i.id, i])), [links]);
	const matesOf = useCallback((id: string) => setMates(links?.items ?? [], linkOf.get(id)), [links, linkOf]);
	const entryById = useMemo(() => new Map([...entries, ...attached].map((e) => [e.id, e])), [entries, attached]);
	const topName = (placeId: string) => {
		const top = paths.find((p) => p.id === placeId)?.topId;
		return paths.find((p) => p.id === top)?.name ?? "somewhere else";
	};
	/** Where a thing is: its own biggest holding, or its host's when it's attached. */
	const whereIs = (id: string) => {
		const entry = entryById.get(id);
		if (!entry) return null;
		const host = entry.attachedToId ? entryById.get(entry.attachedToId) : entry;
		return host ? anchorOf(host.holdings) : null;
	};

	/** The durable members of the moving rows' sets that are somewhere else and would stay behind. */
	function setMembersElsewhere(movingRows: Row[], toPlaceId: string) {
		const moving = new Set(movingRows.map((r) => r.entry.id));
		const seen = new Set<string>();
		const out: { entry: BoardEntry; where: string }[] = [];
		for (const row of movingRows)
			for (const mate of matesOf(row.entry.id)) {
				const entry = entries.find((e) => e.id === mate.id);
				if (!entry || moving.has(entry.id) || seen.has(entry.id)) continue;
				seen.add(entry.id);
				const kept = entry.holdings.filter((h) => h.state !== HoldingState.Out);
				const away = kept.some((h) => h.placeId !== toPlaceId) || (kept.length === 0 && entry.unsorted > 0);
				if (!away) continue;
				const at = anchorOf(kept);
				out.push({ entry, where: at ? (paths.find((p) => p.id === at.placeId)?.path ?? "") : "Not placed" });
			}
		return out;
	}

	/** A row of its own for a set member moved along: everything of it that isn't out. */
	const memberRow = (entry: BoardEntry): Row => {
		const tile = entryTile(entry);
		const holdings = entry.holdings.filter((h) => h.state !== HoldingState.Out);
		return {
			key: entry.id,
			entry,
			label: tile.label ?? tile.title,
			title: tile.title,
			section: sectionOf(entry).label,
			holdings,
			quantity: holdings.length ? holdings.reduce((n, h) => n + h.quantity, 0) : entry.unsorted,
			spots: [],
			haystack: "",
		};
	};

	const [setPrompt, setSetPrompt] = useState<{
		rows: Row[];
		supplies: SupplyRow[];
		to: PlacePath;
		fromSelection: boolean;
		reason: string | null | undefined;
		members: { entry: BoardEntry; where: string }[];
	} | null>(null);

	/** What's attached to a host, as its row lists it, each with its way off. */
	const partsOf = (host: BoardEntry): RowPart[] => [
		...attached
			.filter((a) => a.attachedToId === host.id)
			.map((a) => ({
				key: a.id,
				name: entryTile(a).title,
				detail: a.total > 1 ? `×${a.total}` : null,
				removeLabel: "Detach",
				onRemove: () => setLinkDialog({ kind: "detach", item: a, host }),
			})),
		...(links?.units ?? [])
			.filter((u) => u.hostId === host.id)
			.map((u) => {
				const item = linkOf.get(u.itemId);
				return {
					key: u.id,
					name: item ? entryTile(item).title : "A supply",
					detail: u.openedAt ? `on since ${monthYear.format(u.openedAt)}` : null,
					removeLabel: "Take off",
					onRemove: () =>
						takeOff.mutate(u.id, {
							onSuccess: () => toast.success(`Took the ${item ? entryTile(item).title : "supply"} off`, { description: "It's used up." }),
						}),
				};
			}),
	];

	/** The devices a row goes with (its set, and what it's attached to), for a case or accessory's "Fits …" line. */
	const fitsOf = (entry: BoardEntry) => {
		const self = linkOf.get(entry.id);
		return fitNames([self?.attachedToId ? linkOf.get(self.attachedToId) : null, ...matesOf(entry.id)]);
	};

	/** A row's set: the others' names, and the first one that's in another place or out. */
	const setOf = (row: Row): RowSet | null => {
		const mates = matesOf(row.entry.id);
		if (!mates.length) return null;
		const tops = new Set(row.holdings.map((h) => paths.find((p) => p.id === h.placeId)?.topId));
		const apart = row.holdings.length
			? mates.flatMap((mate) => {
					if (mate.nature !== "Durable") return [];
					const at = whereIs(mate.id);
					if (!at) return [];
					if (at.state === HoldingState.Out) return [`${mateName(mate)} is out with ${at.outTo}`];
					return tops.has(paths.find((p) => p.id === at.placeId)?.topId) ? [] : [`${mateName(mate)} is at ${topName(at.placeId)}`];
				})
			: [];
		return { names: mates.map(mateName), apart: apart.length ? apart[0] + (apart.length > 1 ? ` · +${apart.length - 1} more apart` : "") : null };
	};

	const openEntry = entries.find((e) => e.id === openId) ?? null;
	const sections = [
		...allGroups.map((g) => ({ value: g.key, label: g.label, count: g.rows.reduce((n, r) => n + r.quantity, 0) })),
		...(searchedSupplies.length ? [{ value: SUPPLIES, label: SUPPLIES, count: supplyUnits(searchedSupplies) }] : []),
	];
	const filtering = !!needle || section !== ALL;

	return (
		<DragBoard onDragStart={onDragStart} onDragEnd={onDragEnd}>
			{/* On a desktop the place list and the items each scroll on their own, so a drag
			    can travel the long list of items while the places stay in reach. */}
			<div className="flex flex-col gap-5 pb-24 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-10 lg:pb-0">
				<HeaderMeta>{things(counts.total)}</HeaderMeta>
				<ItemPlacesDialog entry={openEntry} places={places} open={dialogOpen} onOpenChange={setDialogOpen} />

				<aside className="hidden lg:-mx-2 lg:block lg:overflow-y-auto lg:overscroll-contain lg:px-2 lg:pb-8">
					<PlaceRail places={places} paths={paths} counts={counts} view={view} onView={setView} draggingPlace={draggingPlace} />
				</aside>
				<div className="flex items-start gap-2 lg:hidden">
					<div className="min-w-0 flex-1">
						<PlaceChips paths={paths} counts={counts} view={view} onView={setView} />
					</div>
					{/* On a phone the tree, and editing it, opens as a sheet. */}
					<Button variant="outline" size="sm" onClick={() => setTreeOpen(true)} aria-label="Edit places">
						<FolderTree /> Places
					</Button>
					<Dialog open={treeOpen} onOpenChange={setTreeOpen}>
						<DialogContent className="sm:max-w-sm">
							<DialogHeader>
								<DialogTitle>Places</DialogTitle>
							</DialogHeader>
							<PlaceRail
								places={places}
								paths={paths}
								counts={counts}
								view={view}
								onView={(next) => {
									setView(next);
									setTreeOpen(false);
								}}
								draggingPlace={draggingPlace}
							/>
						</DialogContent>
					</Dialog>
				</div>

				<section aria-labelledby="board-view-title" className="flex min-w-0 flex-col gap-4 lg:-mx-2 lg:overflow-y-auto lg:overscroll-contain lg:px-2 lg:pb-24">
					<ViewHeading view={view} places={places} paths={paths} counts={counts} onView={setView} />

					{(rows.length + allSupplies.length > 0 || spotsOfView.length > 0) && (
						<div className="flex flex-col gap-2.5">
							<div className="flex flex-wrap items-center gap-2">
								<div className="relative min-w-0 flex-1 sm:max-w-sm">
									<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
									<input
										value={query}
										onChange={(e) => setQuery(e.target.value)}
										placeholder="Search name, color, brand, spot…"
										aria-label="Search this place"
										className="recessed focus-visible:recessed-focus text-body h-9 w-full rounded-(--control-radius) pr-8 pl-9 outline-none"
									/>
									{query && (
										<button
											type="button"
											onClick={() => setQuery("")}
											aria-label="Clear search"
											className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded-md"
										>
											<X className="size-3.5" />
										</button>
									)}
								</div>
								{spotsOfView.length > 0 && (
									<Segmented
										label="Show"
										value={nested ? "all" : "here"}
										onValueChange={(v) => setNested(v === "all")}
										options={[
											{ value: "all", label: "With spots", title: "Everything here, its spots included" },
											{ value: "here", label: "Only here", title: "Only what's kept in this place itself" },
										]}
									/>
								)}
							</div>
							{sections.length > 1 && (
								<FilterChips
									label="Section"
									value={section}
									onValueChange={setSection}
									options={[{ value: ALL, label: "All", count: searched.reduce((n, r) => n + r.quantity, 0) + supplyUnits(searchedSupplies) }, ...sections]}
								/>
							)}
						</div>
					)}

					{rows.length === 0 && allSupplies.length === 0 && !nested && spotsOfView.length > 0 ? (
						<div className="text-body text-muted-foreground flex flex-col items-center gap-3 rounded-[18px] border border-dashed px-6 py-10 text-center">
							Nothing is kept in this place itself, only in its spots.
							<div className="flex flex-wrap justify-center gap-2">
								{spotsOfView.map((spot) => (
									<Button key={spot.id} variant="outline" size="sm" onClick={() => setView({ kind: "place", placeId: spot.id })}>
										{spot.name}
										<span className="text-muted-foreground tabular-nums">{counts.at.get(spot.id)?.units ?? 0}</span>
									</Button>
								))}
							</div>
							<Button variant="ghost" size="sm" onClick={() => setNested(true)}>
								Show its spots too
							</Button>
						</div>
					) : rows.length === 0 && allSupplies.length === 0 ? (
						<EmptyView view={view} />
					) : visible.length === 0 && supplies.length === 0 ? (
						<div className="text-body text-muted-foreground flex flex-col items-center gap-3 rounded-[18px] border border-dashed px-6 py-12 text-center">
							Nothing matches{needle && ` “${query.trim()}”`}.
							{filtering && (
								<Button
									variant="outline"
									size="sm"
									onClick={() => {
										setQuery("");
										setSection(ALL);
									}}
								>
									Clear filters
								</Button>
							)}
						</div>
					) : (
						<div className="flex flex-col gap-7">
							{groups.map((group) => (
								<RowGroup key={group.key} group={group} selected={selected} onToggleGroup={() => toggleGroup(group)}>
									{group.rows.map((row, i) => (
										<PlaceRow
											key={row.key}
											row={row}
											index={i}
											selected={selected.has(row.key)}
											selecting={selected.size > 0}
											dragCount={selected.has(row.key) ? chosen.length + chosenSupplies.length : 1}
											parts={partsOf(row.entry)}
											set={setOf(row)}
											fits={fitsOf(row.entry)}
											onAttachTo={() => setLinkDialog({ kind: "attachPick", items: [row.entry] })}
											onToggle={(e) => toggle(row, e.shiftKey)}
											onOpen={() => {
												setOpenId(row.entry.id);
												setDialogOpen(true);
											}}
										/>
									))}
								</RowGroup>
							))}
							{supplies.length > 0 && (
								<SuppliesGroup
									rows={supplies}
									placeId={view.kind === "place" ? view.placeId : null}
									paths={paths}
									selected={selected}
									dragCount={chosen.length + chosenSupplies.length}
									onToggle={toggleKey}
									onToggleAll={toggleSupplies}
									onPutOn={(row) => setLinkDialog({ kind: "putOnPick", product: row.product, variant: row.variant })}
								/>
							)}
						</div>
					)}
				</section>

				<BulkBar
					view={view}
					rows={chosen}
					supplies={chosenSupplies}
					paths={paths}
					counts={counts}
					onClear={clear}
					onMoveTo={(to, reason) => moveTo(chosen, chosenSupplies, to, true, { reason })}
					onAttach={() => setLinkDialog({ kind: "attachPick", items: chosen.map((r) => r.entry) })}
				/>
				<MoveSuppliesDialog pending={pending} paths={paths} onClose={() => setPending(null)} onMoved={clear} />
				<LinkDialogs dialog={linkDialog} onDialog={setLinkDialog} entries={entries} links={links} paths={paths} />
				<MoveSetDialog
					pending={setPrompt}
					busy={bulk.isPending}
					onClose={() => setSetPrompt(null)}
					onMove={async (members) => {
						const p = setPrompt!;
						await moveTo([...p.rows, ...members.map(memberRow)], p.supplies, p.to, p.fromSelection, { reason: p.reason, bySet: true });
						setSetPrompt(null);
					}}
				/>
			</div>
		</DragBoard>
	);
}

/** The view's name, the places it sits in, and a one-line summary. */
function ViewHeading({
	view,
	places,
	paths,
	counts,
	onView,
}: {
	view: View;
	places: readonly Place[];
	paths: ReturnType<typeof placePaths>;
	counts: ReturnType<typeof countBoard>;
	onView: (view: View) => void;
}) {
	const restock = view.kind === "place" ? restockOf(view.placeId, places) : null;
	const place = view.kind === "place" ? paths.find((p) => p.id === view.placeId) : null;
	const parents = place ? place.chain.slice(1).reverse() : [];
	const byId = new Map(paths.map((p) => [p.id, p]));
	const at = place ? counts.at.get(place.id) : null;
	const spots = place ? paths.filter((p) => p.chain[1] === place.id).length : 0;

	const title = place?.name ?? "Not placed";
	const icon = place ? <PlaceIcon place={place} hasChildren={spots > 0} /> : <CircleDashed />;
	const summary =
		view.kind === "place"
			? [
					things(at?.units ?? 0),
					spots ? `${spots} ${spots === 1 ? "spot" : "spots"}` : null,
					restock ? `restocks from ${paths.find((p) => p.id === restock)?.path}` : null,
				]
			: [things(counts.unplaced)];

	return (
		<header className="flex items-center gap-3">
			<span className="app-glyph text-brand hidden size-10 shrink-0 items-center justify-center rounded-[12px] sm:inline-flex [&_svg]:size-5">{icon}</span>
			<div className="min-w-0">
				{parents.length > 0 && (
					<nav aria-label="Inside" className="text-meta text-muted-foreground flex items-center gap-0.5">
						{parents.map((id) => (
							<span key={id} className="inline-flex items-center gap-0.5">
								<button type="button" className="hover:text-foreground rounded-sm" onClick={() => onView({ kind: "place", placeId: id })}>
									{byId.get(id)?.name}
								</button>
								<ChevronRight className="size-3" />
							</span>
						))}
					</nav>
				)}
				<h2 id="board-view-title" className="text-title truncate">
					{title}
				</h2>
				<p className="text-meta text-muted-foreground tabular-nums">{summary.filter(Boolean).join(" · ")}</p>
			</div>
		</header>
	);
}

function RowGroup({ group, selected, onToggleGroup, children }: { group: Group; selected: Set<string>; onToggleGroup: () => void; children: ReactNode }) {
	const app = group.appId ? getApp(group.appId) : null;
	const Icon = app?.icon;
	const units = group.rows.reduce((n, r) => n + r.quantity, 0);
	const all = group.rows.every((r) => selected.has(r.key));
	const id = `places-group-${group.key.replace(/\W+/g, "-")}`;

	return (
		<section aria-labelledby={id}>
			<div className="mb-2 flex min-h-7 items-center gap-2 px-1">
				{Icon && <Icon className="size-4 shrink-0" style={{ color: app.accent.base }} strokeWidth={2} />}
				<h3 id={id} className="text-heading truncate">
					{group.label}
				</h3>
				<span className="text-meta text-muted-foreground tabular-nums">{units}</span>
				<Button type="button" variant="ghost" size="xs" className="text-muted-foreground ml-auto" onClick={onToggleGroup}>
					{all ? "Deselect" : "Select all"}
				</Button>
			</div>
			<div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-2">{children}</div>
		</section>
	);
}

function EmptyView({ view }: { view: View }) {
	const [icon, title, line] =
		view.kind === "unplaced"
			? [<CircleDashed key="i" />, "Everything has a place", null]
			: [<MapPin key="i" />, "Nothing here yet", "Select things in another place and move them here."];
	return (
		<div
			key={viewKey(view)}
			className="animate-rise flex flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-[color-mix(in_oklch,var(--brand)_30%,transparent)] px-6 py-16 text-center"
		>
			<span className="app-glyph text-brand mb-1 inline-flex size-12 items-center justify-center rounded-[14px] [&_svg]:size-6">{icon}</span>
			<p className="text-heading">{title}</p>
			{line && <p className="text-meta text-muted-foreground max-w-xs">{line}</p>}
		</div>
	);
}
