"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Archive, Cpu, Link2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { ElectronicKind } from "@/generated/prisma/enums";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { electronicTileContent } from "@/lib/electronic-tile";
import { generateElectronicName } from "@/lib/generate-electronic-name";
import { cn } from "@/lib/utils";
import { Tile, TileBadge, useTileListClass } from "@/components/tile";

import type { ElectronicWithLinks } from "./_data/api";
import { reorderElectronic } from "./_data/api";
import { electronicsKeys } from "./_data/queries";
import { KIND_META } from "./kinds";
import { CreateElectronicDialog, EditElectronicDialog } from "./electronic-dialogs";

interface ElectronicsListProps {
	electronics: ElectronicWithLinks[];
}

// One zone per kind. `kind: 'electronic'` needs adding to ZoneKind in
// src/lib/dnd/zone.ts (a shared file the orchestrator owns); cast at this single
// boundary so the slice type-checks until that literal lands.
const kindZone = (kind: ElectronicKind): Zone => ({
	kind: "electronic" as Zone["kind"],
	ownerId: kind,
});

/** One controlled group per kind; array order = display order (lexorank). */
function buildGroups(electronics: ElectronicWithLinks[]): Record<string, ElectronicWithLinks[]> {
	const groups: Record<string, ElectronicWithLinks[]> = {};
	for (const kind of Object.values(ElectronicKind)) {
		groups[encodeZone(kindZone(kind))] = sortByRank(
			electronics.filter((e) => e.kind === kind),
			(e) => e.order,
		);
	}
	return groups;
}

/** The accessories/devices this item is associated with, as display names. */
function linkedNames(electronic: ElectronicWithLinks): string[] {
	return [...electronic.asDevice.map((l) => generateElectronicName(l.accessory)), ...electronic.asAccessory.map((l) => generateElectronicName(l.device))];
}

export function ElectronicsList({ electronics }: ElectronicsListProps) {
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

	const { groups, props } = useDragBoard<ElectronicWithLinks>({
		groups: () => buildGroups(electronics),
		deps: [electronics],
		onSortableDrop,
	});

	const tileList = useTileListClass(true);
	const [editing, setEditing] = useState<ElectronicWithLinks | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	// Keep the open item fresh after a save re-syncs the list.
	const editingLive = useMemo(() => (editing ? (electronics.find((e) => e.id === editing.id) ?? editing) : null), [editing, electronics]);
	const openEditor = useCallback((electronic: ElectronicWithLinks) => {
		setEditing(electronic);
		setEditOpen(true);
	}, []);

	if (electronics.length === 0)
		return (
			<div className="animate-rise flex flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-[color-mix(in_oklch,var(--brand)_30%,transparent)] px-6 py-16 text-center">
				<span className="app-glyph text-brand inline-flex size-12 items-center justify-center rounded-[14px]">
					<Cpu className="size-6" strokeWidth={1.8} />
				</span>
				<p className="text-heading">No electronics yet</p>
				<CreateElectronicDialog />
			</div>
		);

	return (
		<DragBoard {...props}>
			<DragAnnouncer />
			<EditElectronicDialog electronic={editingLive} open={editOpen} onOpenChange={setEditOpen} />
			<HeaderMeta>
				{electronics.length} {electronics.length === 1 ? "item" : "items"}
			</HeaderMeta>
			<div className="flex flex-col gap-8">
				{Object.values(ElectronicKind).map((kind) => {
					const zone = kindZone(kind);
					const items = groups[encodeZone(zone)] ?? [];
					if (items.length === 0) return null;
					const meta = KIND_META[kind];
					return (
						<section key={kind} aria-labelledby={`kind-${kind}`}>
							<h2 id={`kind-${kind}`} className="text-heading mb-2.5 flex items-center gap-2 px-1">
								<meta.icon className="text-brand size-4" />
								{meta.plural}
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
	const content = electronicTileContent(electronic);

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
							{electronic.inStorage && (
								<TileBadge tone="muted" title="In long-term storage" className="inline-flex items-center">
									<Archive className="size-3" />
								</TileBadge>
							)}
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
