"use client";

import { Backpack as GearIcon, File, HandSoap, Plug } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { Backpack, Layers, Minus, Plus, X } from "lucide-react";
import React from "react";
import { toast } from "sonner";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Tile, TileBadge, TileList, type TileContent } from "@/components/tile";
import { MultiSelectCommand, type MultiSelectGroup } from "@/components/ui/multi-select-command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { EssentialProvision, TripEssentialGroup } from "@/generated/prisma/client";
import { EssentialKind } from "@/generated/prisma/enums";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type AcceptPredicate, type ItemData, type Zone } from "@/lib/dnd/zone";
import { cn, focusOnMount } from "@/lib/utils";

import { essentialRecordId, essentialTileContent, resolveEssentialItem, type PolymorphicItemRow } from "../_data/essential-item";
import { useTripLinks } from "../_data/item-links";
import type { EssentialItemPickOption } from "../_data/essential-catalog";
import { usePlaceLabel } from "../_components/place-label";
import { changeEssentialProvisionDayOrder, moveEssentialProvision } from "./_data/api";
import {
	useCreateEssentialProvisions,
	useCreateTripEssentialGroup,
	useDeleteEssentialProvision,
	useDeleteTripEssentialGroup,
	useImportEssentialGroup,
	useRenameTripEssentialGroup,
} from "./_data/mutations";
import { useSuggestSetMates } from "./set-suggestions";
import { essentialsBoardKeys } from "./_data/queries";
import { DecantPicker, type BoardBottle } from "./decant-picker";
import { canDecant } from "@/lib/liquids-compliance";

/** A provision with its polymorphic item resolved (bathroom variant / electronic / document). */
type Provision = EssentialProvision & PolymorphicItemRow;

/** A premade group template, flattened to the item count it would add. */
export interface BoardGroup {
	id: string;
	name: string;
	itemCount: number;
}

/** Identical items in one bucket collapse to a single tile with a ×N count. */
interface Stack {
	rep: Provision;
	count: number;
	/** Every provision in the stack (the rep included). */
	ids: string[];
}

const APP_ORDER: EssentialKind[] = [EssentialKind.Bathroom, EssentialKind.Document, EssentialKind.Electronic, EssentialKind.Gear];

const APP_ICONS: Record<EssentialKind, React.ReactNode> = {
	[EssentialKind.Bathroom]: <HandSoap className="size-1/2 opacity-50" />,
	[EssentialKind.Document]: <File className="size-1/2 opacity-50" />,
	[EssentialKind.Electronic]: <Plug className="size-1/2 opacity-50" />,
	[EssentialKind.Gear]: <GearIcon className="size-1/2 opacity-50" />,
};

const APP_LABELS: Record<EssentialKind, string> = {
	[EssentialKind.Bathroom]: "Bathroom",
	[EssentialKind.Document]: "Documents",
	[EssentialKind.Electronic]: "Electronics",
	[EssentialKind.Gear]: "Gear",
};

/** Group identical provisions (same resolved item, in the same bottle) into stacks, ordered by dayOrder. */
function toStacks(provisions: Provision[]): Stack[] {
	const byItem = new Map<string, Provision[]>();
	for (const p of provisions) {
		const { kind, itemId } = resolveEssentialItem(p);
		const key = `${kind}:${itemId}:${p.decantContainerId ?? ""}`;
		const list = byItem.get(key) ?? [];
		list.push(p);
		byItem.set(key, list);
	}
	const stacks = [...byItem.values()].map((list) => {
		const sorted = sortByRank(list, (p) => p.dayOrder);
		return { rep: sorted[0], count: sorted.length, ids: sorted.map((p) => p.id) };
	});
	return sortByRank(stacks, (s) => s.rep.dayOrder);
}

const appZone = (kind: EssentialKind): Zone => ({
	kind: "essentialApp",
	ownerId: kind,
});
const subgroupZone = (groupId: string): Zone => ({
	kind: "essentialSubgroup",
	ownerId: groupId,
});

/** The item catalog, per app, that the add pickers offer. */
export interface EssentialCatalog {
	bathroom: EssentialItemPickOption[];
	electronic: EssentialItemPickOption[];
	document: EssentialItemPickOption[];
	gear: EssentialItemPickOption[];
}

const catalogFor = (catalog: EssentialCatalog, kind: EssentialKind): EssentialItemPickOption[] =>
	({
		[EssentialKind.Bathroom]: catalog.bathroom,
		[EssentialKind.Document]: catalog.document,
		[EssentialKind.Electronic]: catalog.electronic,
		[EssentialKind.Gear]: catalog.gear,
	})[kind];

export function EssentialsBoard({
	tripId,
	provisions,
	subGroups,
	catalog,
	bottles,
}: {
	tripId: string;
	provisions: Provision[];
	subGroups: TripEssentialGroup[];
	catalog: EssentialCatalog;
	bottles: BoardBottle[];
}) {
	const queryClient = useQueryClient();

	// How many copies of each bottle already hold something on this trip.
	const decants = React.useMemo(() => {
		const taken = new Map<string, number>();
		for (const p of provisions) if (p.decantContainerId) taken.set(p.decantContainerId, (taken.get(p.decantContainerId) ?? 0) + 1);
		return { bottles, taken };
	}, [bottles, provisions]);
	const invalidateBoard = React.useCallback(
		() =>
			queryClient.invalidateQueries({
				queryKey: essentialsBoardKeys.board(tripId),
			}),
		[queryClient, tripId],
	);

	// Persist a write, then re-sync from the server (the refetch reverts a rejected
	// move and reconciles the optimistic order). `invalidate` runs whether the call
	// succeeds or fails, so a failure rolls the optimistic UI back to server truth.
	const persist = React.useCallback(
		async (call: () => Promise<unknown>, ok: string | null, fail: string) => {
			try {
				await call();
				if (ok) toast.success(ok);
			} catch {
				toast.error(fail);
			} finally {
				await invalidateBoard();
			}
		},
		[invalidateBoard],
	);

	// Each provision resolves to a (kind, itemId); index the kind per provision id so
	// stacking, lane bucketing, and drop-accept all agree on which app a row belongs to.
	const kindByProvision = React.useMemo(() => {
		const map = new Map<string, EssentialKind>();
		for (const p of provisions) map.set(p.id, resolveEssentialItem(p).kind);
		return map;
	}, [provisions]);

	const subGroupsByApp = React.useMemo(() => {
		// A sub-group's app is the kind of the items inside it (sub-groups carry no
		// kind of their own); fall back to its first member, else show it under every
		// app it has members in. In practice an imported template is single-app.
		const map = new Map<EssentialKind, TripEssentialGroup[]>();
		const appOf = new Map<string, EssentialKind>();
		for (const p of provisions) {
			if (p.tripEssentialGroupId && !appOf.has(p.tripEssentialGroupId)) {
				const kind = kindByProvision.get(p.id);
				if (kind) appOf.set(p.tripEssentialGroupId, kind);
			}
		}
		for (const g of subGroups) {
			const kind = appOf.get(g.id) ?? EssentialKind.Bathroom;
			const list = map.get(kind) ?? [];
			list.push(g);
			map.set(kind, list);
		}
		return map;
	}, [subGroups, provisions, kindByProvision]);

	const groupApp = React.useMemo(() => {
		const map = new Map<string, EssentialKind>();
		for (const [kind, groups] of subGroupsByApp) for (const g of groups) map.set(g.id, kind);
		return map;
	}, [subGroupsByApp]);

	// A lane / sub-group only accepts essentials from the SAME app (whether the source
	// is free or inside any sub-group of that app), so dnd-kit never highlights or
	// live-sorts a drop across apps. Predicates are memoized (stable identity for
	// dnd-kit) and read the latest groupApp via a ref so a source sitting in a
	// sub-group still resolves to its app.
	const groupAppRef = React.useRef(groupApp);
	React.useLayoutEffect(() => {
		groupAppRef.current = groupApp;
	});

	/** Resolve a source's app + current sub-group from its zone data. */
	const resolveSource = React.useCallback((source: { data?: unknown }): { app: EssentialKind | undefined; groupId: string | null } => {
		const z = (source.data as ItemData | undefined)?.zone;
		if (!z) return { app: undefined, groupId: null };
		if (z.kind === "essentialSubgroup") {
			return {
				app: groupAppRef.current.get(z.ownerId),
				groupId: z.ownerId,
			};
		}
		// kind 'essentialApp': ownerId IS the EssentialKind and the source is free.
		return { app: z.ownerId as EssentialKind, groupId: null };
	}, []);

	// FREE app bucket: accepts a source iff it shares this app (source may be free OR
	// in any sub-group of this app).
	const acceptByApp = React.useMemo(
		() => new Map(APP_ORDER.map((kind): [EssentialKind, AcceptPredicate] => [kind, (source) => resolveSource(source).app === kind])),
		[resolveSource],
	);

	// SUB-GROUP bucket: accepts a source iff it shares this app AND is not sitting in a
	// DIFFERENT sub-group (source is free here, or already in THIS sub-group) —
	// enforces "free ↔ sub-group OK, sub-group → other sub-group NOT". Each SubGroup
	// memoizes its own predicate from this factory.
	const acceptForSubgroup = React.useCallback(
		(groupId: string): AcceptPredicate =>
			(source) => {
				const thisApp = groupAppRef.current.get(groupId);
				const { app, groupId: sourceGroupId } = resolveSource(source);
				if (app !== thisApp) return false;
				return sourceGroupId === null || sourceGroupId === groupId;
			},
		[resolveSource],
	);

	// Reps (one per item) per bucket, sorted by dayOrder — the controlled groups.
	// Counts come from the per-bucket stacks, keyed by rep id, so a tile's ×N badge and
	// indices line up with these arrays.
	const stacksByZone = React.useMemo(() => {
		const map = new Map<string, Stack[]>();
		for (const kind of APP_ORDER) {
			map.set(encodeZone(appZone(kind)), toStacks(provisions.filter((p) => kindByProvision.get(p.id) === kind && (p.tripEssentialGroupId ?? null) === null)));
		}
		for (const g of subGroups) {
			map.set(encodeZone(subgroupZone(g.id)), toStacks(provisions.filter((p) => (p.tripEssentialGroupId ?? null) === g.id)));
		}
		return map;
	}, [provisions, subGroups, kindByProvision]);

	const stackByRep = React.useMemo(() => {
		const map = new Map<string, Stack>();
		for (const stacks of stacksByZone.values()) for (const s of stacks) map.set(s.rep.id, s);
		return map;
	}, [stacksByZone]);

	const buildGroups = React.useCallback(() => {
		const out: Record<string, Provision[]> = {};
		for (const [key, stacks] of stacksByZone) out[key] = stacks.map((s) => s.rep);
		return out;
	}, [stacksByZone]);

	const onSortableDrop = React.useCallback(
		(drop: SortableDrop<Provision>) => {
			const { id, toZone, destItems, index, sameZone } = drop;
			const rank = rankForNeighbors(destItems, index, (p) => p.dayOrder);
			if (sameZone) {
				void persist(() => changeEssentialProvisionDayOrder(id, rank), null, "Could not reorder essential");
				return;
			}
			// Cross-app / cross-subgroup are blocked at the accept level, so the
			// destination is always a valid bucket for this item.
			const destGroupId = toZone.kind === "essentialSubgroup" ? toZone.ownerId : null;
			void persist(
				() =>
					moveEssentialProvision(id, {
						tripEssentialGroupId: destGroupId,
						dayOrder: rank,
					}),
				null,
				"Could not move essential",
			);
		},
		[persist],
	);

	const { groups: boardGroups, props } = useDragBoard<Provision>({
		groups: buildGroups,
		deps: [provisions, subGroups],
		onSortableDrop,
	});

	const stacksFor = React.useCallback(
		(zone: Zone): Stack[] =>
			(boardGroups[encodeZone(zone)] ?? []).map((rep) => {
				const stack = stackByRep.get(rep.id);
				return { rep, count: stack?.count ?? 1, ids: stack?.ids ?? [rep.id] };
			}),
		[boardGroups, stackByRep],
	);

	return (
		<DecantContext.Provider value={decants}>
			<DragBoard {...props}>
				<DragAnnouncer />
				<div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start 2xl:grid-cols-4">
					{APP_ORDER.map((kind) => (
						<AppLane
							key={kind}
							tripId={tripId}
							kind={kind}
							catalog={catalogFor(catalog, kind)}
							accept={acceptByApp.get(kind)!}
							acceptSubgroup={acceptForSubgroup}
							free={stacksFor(appZone(kind))}
							subGroups={subGroupsByApp.get(kind) ?? []}
							stacksFor={(groupId) => stacksFor(subgroupZone(groupId))}
						/>
					))}
				</div>
			</DragBoard>
		</DecantContext.Provider>
	);
}

/** The user's travel bottles and how many of each are taken on this trip, for each tile's decant picker. */
const DecantContext = React.createContext<{ bottles: BoardBottle[]; taken: Map<string, number> }>({ bottles: [], taken: new Map() });

function AppLane({
	tripId,
	kind,
	catalog,
	accept,
	acceptSubgroup,
	free,
	subGroups,
	stacksFor,
}: {
	tripId: string;
	kind: EssentialKind;
	catalog: EssentialItemPickOption[];
	accept: AcceptPredicate;
	acceptSubgroup: (groupId: string) => AcceptPredicate;
	free: Stack[];
	subGroups: TripEssentialGroup[];
	stacksFor: (groupId: string) => Stack[];
}) {
	const zone: Zone = { kind: "essentialApp", ownerId: kind };
	const total = free.reduce((n, s) => n + s.count, 0) + subGroups.reduce((n, g) => n + stacksFor(g.id).reduce((m, s) => m + s.count, 0), 0);

	return (
		<section data-testid="essential-app-lane" data-app={kind} className="card-surface animate-rise flex flex-col gap-2 rounded-2xl p-3">
			<header className="flex items-center gap-2.5 pb-1">
				<span className="app-glyph text-brand flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4.5 [&_svg]:opacity-100">
					{APP_ICONS[kind]}
				</span>
				<h2 className="text-heading flex-1">{APP_LABELS[kind]}</h2>
				<span className="text-meta text-muted-foreground tabular-nums">{total}</span>
				<NewGroupButton tripId={tripId} kind={kind} free={free} catalog={catalog} />
			</header>

			{subGroups.map((group) => (
				<SubGroup key={group.id} group={group} acceptFor={acceptSubgroup} stacks={stacksFor(group.id)} />
			))}

			<DropZone
				zone={zone}
				accepts={accept}
				className={cn(
					"flex min-h-12 flex-1 flex-col gap-1.5 rounded-xl transition-colors duration-(--dur-fast) ease-(--ease-out)",
					"data-[drop-target]:bg-accent",
				)}
			>
				{free.length === 0 && subGroups.length === 0 ? (
					<p className="text-meta text-muted-foreground border-brand/20 flex flex-1 items-center justify-center rounded-xl border border-dashed py-5">
						No {APP_LABELS[kind].toLowerCase()} yet
					</p>
				) : (
					<TileList>
						{free.map((stack, index) => (
							<StackTile key={stack.rep.id} tripId={tripId} stack={stack} index={index} zone={zone} accept={accept} groupId={null} />
						))}
					</TileList>
				)}
			</DropZone>
		</section>
	);
}

function SubGroup({ group, acceptFor, stacks }: { group: TripEssentialGroup; acceptFor: (groupId: string) => AcceptPredicate; stacks: Stack[] }) {
	const accept = React.useMemo(() => acceptFor(group.id), [acceptFor, group.id]);
	const zone: Zone = { kind: "essentialSubgroup", ownerId: group.id };

	// The WHOLE card is the drop zone (header + items), so dropping anywhere on a
	// sub-group lands — small sub-groups otherwise had a drop area too thin to hit.
	return (
		<div data-testid="essential-subgroup" data-group-id={group.id}>
			<DropZone
				zone={zone}
				accepts={accept}
				className={cn(
					"bg-brand/[0.06] ring-brand/15 flex flex-col gap-1.5 rounded-xl p-1.5 ring-1 transition-colors duration-(--dur-fast) ease-(--ease-out)",
					"data-[drop-target]:bg-brand/12",
				)}
			>
				<div className="flex items-center gap-1.5 pl-1.5">
					<Layers className="text-brand size-3.5 shrink-0" />
					<SubGroupName group={group} />
					<DeleteSubGroupButton group={group} />
				</div>
				{stacks.length === 0 ? (
					<p className="text-meta text-muted-foreground px-1 py-2 text-center">Drop items here</p>
				) : (
					<TileList>
						{stacks.map((stack, index) => (
							<StackTile key={stack.rep.id} tripId={group.tripId} stack={stack} index={index} zone={zone} accept={accept} groupId={group.id} />
						))}
					</TileList>
				)}
			</DropZone>
		</div>
	);
}

/** A host's tile says what rides along with it ("with ESR Case"). */
function withAttached(content: TileContent, line: string | null): TileContent {
	if (!line) return content;
	return { ...content, subtitle: typeof content.subtitle === "string" && content.subtitle ? `${content.subtitle} · ${line}` : line };
}

function StackTile({
	tripId,
	stack,
	index,
	zone,
	accept,
	groupId,
}: {
	tripId: string;
	stack: Stack;
	index: number;
	zone: Zone;
	accept: AcceptPredicate;
	groupId: string | null;
}) {
	const createProvisions = useCreateEssentialProvisions(tripId);
	const deleteProvision = useDeleteEssentialProvision(tripId);
	const isPending = createProvisions.isPending || deleteProvision.isPending;
	const { rep, count } = stack;
	const item = resolveEssentialItem(rep);
	const decants = React.useContext(DecantContext);
	const links = useTripLinks();
	const product = rep.variant?.item.bathroomProduct;
	const decantable = !!rep.variant && !!product && !!rep.variant.item.nature && canDecant(rep.variant.item.nature, product.form);
	// Its own bottle doesn't count as taken by something else.
	const taken = React.useMemo(() => {
		if (!rep.decantContainerId) return decants.taken;
		const map = new Map(decants.taken);
		map.set(rep.decantContainerId, (map.get(rep.decantContainerId) ?? 1) - 1);
		return map;
	}, [decants.taken, rep.decantContainerId]);

	async function addOne() {
		try {
			await createProvisions.mutateAsync({
				items: [{ kind: item.kind, itemId: item.itemId }],
				tripEssentialGroupId: groupId,
			});
		} catch {
			toast.error("Could not add");
		}
	}

	async function removeOne() {
		try {
			await deleteProvision.mutateAsync(rep.id);
		} catch {
			toast.error("Could not remove");
		}
	}

	return (
		<Sortable id={rep.id} index={index} type="essential" zone={zone} accept={accept}>
			{({ ref, isDragging, isDropTarget }) => (
				<Tile
					ref={ref}
					content={withAttached(essentialTileContent(item, APP_ICONS[item.kind]), links.withLine(essentialRecordId(rep)))}
					isDragging={isDragging}
					isDropTarget={isDropTarget}
					dimmed={isPending}
					data-testid="essential-tile"
					data-name={item.name}
					badges={
						count > 1 && (
							<TileBadge data-testid="essential-stack-count" title={`${count} packed`}>
								×{count}
							</TileBadge>
						)
					}
					actions={
						<span className="bg-card/90 recessed flex items-center rounded-full shadow-sm backdrop-blur-sm">
							{decantable && (
								<DecantPicker
									tripId={tripId}
									provisionId={rep.id}
									productName={item.title}
									form={product.form ?? null}
									productMl={rep.variant?.capacityMl ?? null}
									current={rep.decantContainerId ? { containerId: rep.decantContainerId, fillMl: rep.fillMl } : null}
									out={!!rep.decantOutAt}
									bottles={decants.bottles}
									taken={taken}
								/>
							)}
							<Button
								type="button"
								variant="ghost"
								size="icon-xs"
								className="rounded-full"
								aria-label={count > 1 ? "Remove one" : `Remove ${item.name}`}
								disabled={isPending}
								onClick={removeOne}
							>
								{count > 1 ? <Minus className="size-3.5" /> : <X className="size-3.5" />}
							</Button>
							<Button type="button" variant="ghost" size="icon-xs" className="rounded-full" aria-label="Add one" disabled={isPending} onClick={addOne}>
								<Plus className="size-3.5" />
							</Button>
						</span>
					}
				/>
			)}
		</Sortable>
	);
}

function SubGroupName({ group }: { group: TripEssentialGroup }) {
	const [editing, setEditing] = React.useState(false);
	const [value, setValue] = React.useState(group.name);
	const renameGroup = useRenameTripEssentialGroup(group.tripId);

	function commit() {
		setEditing(false);
		if (value.trim() === group.name.trim() || !value.trim()) {
			setValue(group.name);
			return;
		}
		void renameGroup.mutateAsync({
			id: group.id,
			input: { name: value.trim() },
		});
	}

	if (editing) {
		return (
			<Input
				ref={focusOnMount}
				value={value}
				onChange={(e) => setValue(e.target.value)}
				onBlur={commit}
				onKeyDown={(e) => {
					if (e.key === "Enter") commit();
					if (e.key === "Escape") {
						setValue(group.name);
						setEditing(false);
					}
				}}
				className="text-label h-6 flex-1 px-1 py-0"
			/>
		);
	}

	return (
		<button
			type="button"
			onClick={() => setEditing(true)}
			className="text-label text-brand-ink hover-hover:hover:underline flex-1 truncate text-left"
			title="Rename sub-group"
		>
			{group.name}
		</button>
	);
}

function DeleteSubGroupButton({ group }: { group: TripEssentialGroup }) {
	const deleteGroup = useDeleteTripEssentialGroup(group.tripId);
	const pending = deleteGroup.isPending;
	return (
		<Button
			type="button"
			variant="ghost"
			size="icon-xs"
			aria-label={`Ungroup ${group.name}`}
			title="Ungroup (keeps the items in this app)"
			loading={pending}
			onClick={() => void deleteGroup.mutateAsync(group.id)}
			className="text-muted-foreground hover-hover:hover:text-foreground shrink-0"
		>
			{!pending && <X className="size-3.5" />}
		</Button>
	);
}

/**
 * "+" on an app's lane: a new sub-group IN THAT APP. A sub-group's app is the app
 * of what's inside it, so it's created with its first members — items already on
 * the trip and/or new ones from the catalog — and lands in this lane.
 */
function NewGroupButton({ tripId, kind, free, catalog }: { tripId: string; kind: EssentialKind; free: Stack[]; catalog: EssentialItemPickOption[] }) {
	const [open, setOpen] = React.useState(false);
	const [name, setName] = React.useState("");
	const [selected, setSelected] = React.useState<string[]>([]);
	const createGroup = useCreateTripEssentialGroup(tripId);
	const label = APP_LABELS[kind];
	const placeLabel = usePlaceLabel();

	type Option = { key: string; name: string; imageKey: string | null };
	const onTrip: Option[] = free.map((s) => {
		const item = resolveEssentialItem(s.rep);
		return { key: `stack:${s.rep.id}`, name: s.count > 1 ? `${item.name} ×${s.count}` : item.name, imageKey: item.imageKey };
	});
	const groups: MultiSelectGroup<Option>[] = [
		{ heading: "On this trip", items: onTrip },
		{ heading: `Add from ${label}`, items: catalog.map((o) => ({ key: o.key, name: placeLabel(o.name, o.placedItemId), imageKey: o.imageKey })) },
	];

	function onOpenChange(next: boolean) {
		setOpen(next);
		if (!next) {
			setSelected([]);
			setName("");
		}
	}

	async function onCreate() {
		const provisionIds = free.filter((s) => selected.includes(`stack:${s.rep.id}`)).flatMap((s) => s.ids);
		const items = catalog.filter((o) => selected.includes(o.key)).map((o) => ({ kind: o.kind, itemId: o.itemId }));
		try {
			await createGroup.mutateAsync({ name: name.trim() || "New group", provisionIds, items });
		} catch {
			return;
		}
		onOpenChange(false);
	}

	return (
		<Popover open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon-xs"
						aria-label={`New ${label} group`}
						title={`New ${label.toLowerCase()} group`}
						className="text-muted-foreground hover-hover:hover:text-foreground shrink-0"
					>
						<Plus className="size-4" />
					</Button>
				}
			/>
			<PopoverContent align="end" className="w-80 gap-0 p-0">
				<div className="p-2 pb-0">
					<Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name" aria-label="Group name" />
				</div>
				<MultiSelectCommand
					groups={groups}
					getKey={(o) => o.key}
					getLabel={(o) => o.name}
					getImageKey={(o) => o.imageKey}
					value={selected}
					onValueChange={setSelected}
					placeholder={`Search ${label.toLowerCase()}…`}
					emptyText="No items found."
					className="max-h-72"
				/>
				<div className="border-border flex items-center justify-between gap-2 border-t p-2">
					<span className="text-muted-foreground text-meta pl-1">{selected.length} selected</span>
					<Button type="button" variant="brand" size="sm" loading={createGroup.isPending} disabled={selected.length === 0} onClick={onCreate}>
						Create group
					</Button>
				</div>
			</PopoverContent>
		</Popover>
	);
}

export function AddEssentials({ tripId, catalog }: { tripId: string; catalog: EssentialCatalog }) {
	const [open, setOpen] = React.useState(false);
	const [selected, setSelected] = React.useState<string[]>([]);
	const createProvisions = useCreateEssentialProvisions(tripId);
	const isPending = createProvisions.isPending;
	const placeLabel = usePlaceLabel();

	// One flat lookup so a selected key resolves back to its (kind, itemId) pick.
	const byKey = React.useMemo(() => {
		const map = new Map<string, EssentialItemPickOption>();
		for (const opt of [...catalog.bathroom, ...catalog.electronic, ...catalog.document, ...catalog.gear]) map.set(opt.key, opt);
		return map;
	}, [catalog]);

	const isEmpty = byKey.size === 0;
	const suggestSetMates = useSuggestSetMates(tripId, [...byKey.values()]);
	// An attached part (a case on the iPad) comes with its host: it isn't offered on its own.
	const { isAttached } = useTripLinks();

	const groups: MultiSelectGroup<EssentialItemPickOption>[] = React.useMemo(() => {
		const loose = (o: EssentialItemPickOption) => !isAttached(o.placedItemId);
		return [
			{ heading: APP_LABELS[EssentialKind.Bathroom], items: catalog.bathroom.filter(loose) },
			{ heading: APP_LABELS[EssentialKind.Document], items: catalog.document.filter(loose) },
			{
				heading: APP_LABELS[EssentialKind.Electronic],
				items: catalog.electronic.filter(loose),
			},
			{ heading: APP_LABELS[EssentialKind.Gear], items: catalog.gear.filter(loose) },
		];
	}, [catalog, isAttached]);

	function onOpenChange(next: boolean) {
		setOpen(next);
		if (!next) setSelected([]);
	}

	async function onAdd() {
		if (selected.length === 0) return;
		const picked = selected.map((key) => byKey.get(key)).filter((opt): opt is EssentialItemPickOption => opt !== undefined);
		const items = picked.map((opt) => ({ kind: opt.kind, itemId: opt.itemId }));
		try {
			await createProvisions.mutateAsync({ items });
		} catch {
			toast.error("Could not add essentials");
			return;
		}
		suggestSetMates(picked);
		setSelected([]);
		setOpen(false);
	}

	return (
		<Popover open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger
				render={
					<Button variant="outline" size="sm">
						<Plus className="size-4" />
						Add
					</Button>
				}
			/>
			<PopoverContent align="end" className="w-80 gap-0 p-0">
				{isEmpty ? (
					<EmptyState className="border-0 bg-transparent" icon={<Backpack />} title="Nothing to add yet" description="Add some to your closet first." />
				) : (
					<>
						<MultiSelectCommand
							groups={groups}
							getKey={(o) => o.key}
							getLabel={(o) => placeLabel(o.name, o.placedItemId)}
							getImageKey={(o) => o.imageKey}
							value={selected}
							onValueChange={setSelected}
							placeholder="Search items…"
							emptyText="No items found."
							className="max-h-72"
						/>
						<div className="border-border flex items-center justify-between gap-2 border-t p-2">
							<span className="text-meta text-muted-foreground pl-1">{selected.length} selected</span>
							<Button type="button" variant="brand" size="sm" loading={isPending} disabled={selected.length === 0} onClick={onAdd}>
								Add{selected.length > 0 ? ` ${selected.length}` : ""}
							</Button>
						</div>
					</>
				)}
			</PopoverContent>
		</Popover>
	);
}

export function AddGroup({ tripId, groups }: { tripId: string; groups: BoardGroup[] }) {
	const [open, setOpen] = React.useState(false);
	const [pendingId, setPendingId] = React.useState<string | null>(null);
	const importGroup_ = useImportEssentialGroup(tripId);

	async function importGroup(group: BoardGroup) {
		setPendingId(group.id);
		let res;
		try {
			res = await importGroup_.mutateAsync({ groupId: group.id });
		} catch {
			setPendingId(null);
			toast.error("Could not import group");
			return;
		}
		setPendingId(null);
		if (res.type === "warning") {
			toast.warning(res.message);
			return;
		}
		toast.success(`Imported ${group.name}`);
		setOpen(false);
	}

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				render={
					<Button variant="outline" size="sm">
						<Layers className="size-4" />
						Import group
					</Button>
				}
			/>
			<PopoverContent align="end" className="w-72 p-2">
				{groups.length === 0 ? (
					<EmptyState
						className="border-0 bg-transparent"
						icon={<Layers />}
						title="No groups yet"
						description="Create essential-group templates to import them."
					/>
				) : (
					<div className="flex flex-col gap-0.5">
						{groups.map((group) => (
							<Button
								key={group.id}
								type="button"
								variant="ghost"
								loading={pendingId === group.id}
								disabled={pendingId !== null}
								onClick={() => importGroup(group)}
								className="h-auto justify-between gap-2 px-2 py-1.5 text-left font-normal"
							>
								<span className="truncate">{group.name}</span>
								<span className="text-meta text-muted-foreground shrink-0 tabular-nums">{group.itemCount}</span>
							</Button>
						))}
					</div>
				)}
			</PopoverContent>
		</Popover>
	);
}
