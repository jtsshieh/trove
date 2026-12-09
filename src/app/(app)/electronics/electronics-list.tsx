"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Cpu, Link2, MonitorSmartphone, Palette, Shapes, Tag } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { DeviceType, ElectronicKind } from "@/generated/prisma/enums";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { electronicTileContent } from "@/lib/electronic-tile";
import { generateElectronicName } from "@/lib/generate-electronic-name";
import { cn } from "@/lib/utils";
import { useLinkedItem } from "@/lib/use-linked-item";
import { Tile, TileBadge, useTileListClass } from "@/components/tile";

import type { ElectronicWithLinks } from "./_data/api";
import { reorderElectronic } from "./_data/api";
import { electronicsKeys } from "./_data/queries";
import { DEVICE_TYPE_META, KIND_DEVICE_TYPES, KIND_META, type ElectronicsTab } from "./kinds";
import { CreateElectronicDialog, EditElectronicDialog } from "./electronic-dialogs";
import { PlaceBadge } from "@/components/places/place-filter";
import { useItemFilters, type FilterField } from "@/components/filter-menu";
import { swatchFor } from "@/app/(app)/closet/clothing/constants";

const ELECTRONIC_FILTERS: FilterField<ElectronicWithLinks>[] = [
	{
		key: "type",
		label: "Type",
		icon: <Shapes />,
		value: (e) => e.kind,
		optionLabel: (v) => KIND_META[v as ElectronicKind].plural,
		order: Object.values(ElectronicKind),
	},
	{
		key: "deviceType",
		label: "Device type",
		icon: <MonitorSmartphone />,
		value: (e) => e.deviceType,
		optionLabel: (v) => DEVICE_TYPE_META[v as DeviceType].plural,
		order: Object.values(DeviceType),
	},
	{ key: "brand", label: "Brand", icon: <Tag />, value: (e) => e.brandName },
	{ key: "color", label: "Color", icon: <Palette />, value: (e) => e.color, swatch: (v) => swatchFor(v) },
];

interface ElectronicsListProps {
	electronics: ElectronicWithLinks[];
	/** The tab: which kinds it lists, and whether its sections are device types or kinds. */
	tab: ElectronicsTab;
	/** Every part (NAS drives, filters…), opened from its device's dialog. */
	parts: ElectronicWithLinks[];
}

/** One section of a tab: a device type ("Phones") or a kind ("Cables"), as its own drag zone. */
interface Section {
	id: string;
	zone: Zone;
	label: string;
	icon: React.ComponentType<{ className?: string }>;
	matches: (e: ElectronicWithLinks) => boolean;
}

function tabSections(tab: ElectronicsTab): Section[] {
	if (!tab.byType)
		return tab.kinds.map((kind) => ({
			id: kind,
			zone: kindZone(kind),
			label: KIND_META[kind].plural,
			icon: KIND_META[kind].icon,
			matches: (e) => e.kind === kind,
		}));
	return tab.kinds.flatMap((kind) =>
		(KIND_DEVICE_TYPES[kind] ?? []).map((type) => ({
			id: `${kind}-${type}`,
			zone: kindZone(`${kind}:${type}`),
			label: DEVICE_TYPE_META[type].plural,
			icon: DEVICE_TYPE_META[type].icon,
			// An item without a type sits with Other.
			matches: (e: ElectronicWithLinks) => e.kind === kind && (e.deviceType ?? DeviceType.Other) === type,
		})),
	);
}

// One zone per kind. `kind: 'electronic'` needs adding to ZoneKind in
// src/lib/dnd/zone.ts (a shared file the orchestrator owns); cast at this single
// boundary so the slice type-checks until that literal lands.
const kindZone = (kind: string): Zone => ({
	kind: "electronic" as Zone["kind"],
	ownerId: kind,
});

/** One controlled group per section; array order = display order (lexorank). */
function buildGroups(electronics: ElectronicWithLinks[], sections: Section[]): Record<string, ElectronicWithLinks[]> {
	const groups: Record<string, ElectronicWithLinks[]> = {};
	for (const section of sections)
		groups[encodeZone(section.zone)] = sortByRank(
			electronics.filter((e) => section.matches(e)),
			(e) => e.order,
		);
	return groups;
}

/** The accessories/devices this item is associated with, as display names. */
function linkedNames(electronic: ElectronicWithLinks): string[] {
	return [...electronic.asDevice.map((l) => generateElectronicName(l.accessory)), ...electronic.asAccessory.map((l) => generateElectronicName(l.device))];
}

export function ElectronicsList({ electronics, tab, parts }: ElectronicsListProps) {
	const partsById = useMemo(() => new Map(parts.map((p) => [p.id, p])), [parts]);
	const sections = useMemo(() => tabSections(tab), [tab]);
	const queryClient = useQueryClient();
	const invalidate = useCallback(
		() =>
			queryClient.invalidateQueries({
				queryKey: electronicsKeys.electronics,
			}),
		[queryClient],
	);

	// Reorder is the only persisted op (cross-kind is blocked by acceptSameZone),
	// so a drop never crosses kind groups. Compute the rank from the item's final
	// neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<ElectronicWithLinks>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (e) => e.order);
			void (async () => {
				try {
					await reorderElectronic(drop.id, order);
				} catch {
					toast.error("Could not reorder");
				} finally {
					await invalidate();
				}
			})();
		},
		[invalidate],
	);

	const { visible, control } = useItemFilters(electronics, ELECTRONIC_FILTERS, "mb-4");
	const { groups, props } = useDragBoard<ElectronicWithLinks>({
		groups: () => buildGroups(visible, sections),
		deps: [visible, sections],
		onSortableDrop,
	});

	const tileList = useTileListClass(true);
	const [editing, setEditing] = useState<ElectronicWithLinks | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	// Keep the open item fresh after a save re-syncs the list.
	const editingLive = useMemo(
		() => (editing ? (electronics.find((e) => e.id === editing.id) ?? partsById.get(editing.id) ?? editing) : null),
		[editing, electronics, partsById],
	);
	const openEditor = useCallback((electronic: ElectronicWithLinks) => {
		setEditing(electronic);
		setEditOpen(true);
	}, []);
	// Orders links here with ?item= to open one item: a listed one, a part, or an archived one.
	const linkable = useMemo(() => [...electronics, ...parts], [electronics, parts]);
	useLinkedItem(linkable, openEditor);

	if (electronics.length === 0)
		return (
			<div className="animate-rise flex flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-[color-mix(in_oklch,var(--brand)_30%,transparent)] px-6 py-16 text-center">
				<span className="app-glyph text-brand inline-flex size-12 items-center justify-center rounded-[14px]">
					<Cpu className="size-6" strokeWidth={1.8} />
				</span>
				<p className="text-heading">Nothing here yet</p>
				<CreateElectronicDialog defaultKind={tab.kinds[0]} />
			</div>
		);

	return (
		<DragBoard {...props}>
			<DragAnnouncer />
			<EditElectronicDialog
				electronic={editingLive}
				open={editOpen}
				onOpenChange={setEditOpen}
				onOpenPart={(id) => {
					const part = partsById.get(id);
					if (part) setEditing(part);
				}}
			/>
			<HeaderMeta>
				{electronics.length} {electronics.length === 1 ? "item" : "items"}
			</HeaderMeta>
			{control}
			<div className="flex flex-col gap-8">
				{sections.map((section) => {
					const zone = section.zone;
					const items = groups[encodeZone(zone)] ?? [];
					if (items.length === 0) return null;
					return (
						<section key={section.id} aria-labelledby={`kind-${section.id}`}>
							<h2 id={`kind-${section.id}`} className="text-heading mb-2.5 flex items-center gap-2 px-1">
								<section.icon className="text-brand size-4" />
								{section.label}
								<span className="text-meta text-muted-foreground font-normal tabular-nums">{items.length}</span>
							</h2>
							<DropZone
								zone={zone}
								accepts={acceptSameZone(zone)}
								className={cn(tileList, "data-[drop-target]:bg-brand/[0.06] -m-1 rounded-[18px] p-1 transition-colors duration-(--dur-fast)")}
							>
								{items.map((electronic, index) => (
									<ElectronicCard key={electronic.id} electronic={electronic} index={index} zone={zone} onOpen={openEditor} />
								))}
							</DropZone>
						</section>
					);
				})}
			</div>
		</DragBoard>
	);
}

/** One electronic as the shared Tile: drag to reorder, click (or Enter) to edit. */
function ElectronicCard({
	electronic,
	index,
	zone,
	onOpen,
}: {
	electronic: ElectronicWithLinks;
	index: number;
	zone: Zone;
	onOpen: (electronic: ElectronicWithLinks) => void;
}) {
	const links = linkedNames(electronic);
	// The devices it fits, by model ("iPad Pro 13-inch (M4) Wi-Fi"), for cases and screen protectors.
	const content = electronicTileContent(
		electronic,
		electronic.asAccessory.map(({ device }) => [device.line, device.name].filter(Boolean).join(" ")),
		electronic.asDevice
			.filter(({ accessory }) => accessory.kind === ElectronicKind.Part)
			.map(({ accessory }) => `${accessory.quantity > 1 ? `${accessory.quantity}× ` : ""}${accessory.line || accessory.name}`),
	);

	return (
		<Sortable
			id={electronic.id}
			index={index}
			// `type: 'electronic'` needs adding to ItemType in src/lib/dnd/zone.ts; cast
			// at this single boundary so the slice type-checks until that literal lands.
			type={"electronic" as Parameters<typeof Sortable>[0]["type"]}
			zone={zone}
			accept={acceptSameZone(zone)}
		>
			{({ ref, handleRef, isDragging, isDropTarget }) => (
				<Tile
					ref={(node) => {
						ref(node);
						handleRef(node);
					}}
					content={content}
					isDragging={isDragging}
					isDropTarget={isDropTarget}
					data-testid="electronic-card"
					data-item-id={electronic.id}
					data-name={content.label}
					role="button"
					tabIndex={0}
					aria-label={`Edit ${content.label}`}
					onClick={() => onOpen(electronic)}
					onKeyDown={(e) => {
						if (e.key === "Enter") onOpen(electronic);
					}}
					className="animate-rise focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] outline-none"
					style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
					badges={
						<>
							<PlaceBadge itemId={electronic.id} />
							{links.length > 0 && (
								<TileBadge tone="muted" title={`Goes with ${links.join(", ")}`} className="inline-flex items-center gap-0.5">
									<Link2 className="size-3" />
									{links.length}
								</TileBadge>
							)}
							{electronic.quantity > 1 && (
								<TileBadge data-testid="quantity-badge" tone="brand">
									×{electronic.quantity}
								</TileBadge>
							)}
						</>
					}
				/>
			)}
		</Sortable>
	);
}
