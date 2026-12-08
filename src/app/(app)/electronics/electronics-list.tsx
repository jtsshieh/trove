"use client";

import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Cpu, Link2 } from "lucide-react";
import { useCallback } from "react";
import { toast } from "sonner";

import { ElectronicKind } from "@/generated/prisma/enums";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

import type { ElectronicWithLinks } from "./_data/api";
import { reorderElectronic } from "./_data/api";
import { electronicsKeys } from "./_data/queries";
import { KIND_META } from "./kinds";
import { CreateElectronicDialog, DeleteElectronicDialog, EditElectronicDialog } from "./electronic-dialogs";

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
	return [...electronic.asDevice.map((l) => l.accessory.name), ...electronic.asAccessory.map((l) => l.device.name)];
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
					toast.success("Reordered");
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
								className="data-[drop-target]:bg-brand/[0.06] -m-1 grid grid-cols-1 gap-3 rounded-[18px] p-1 transition-colors duration-(--dur-fast) sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
							>
								{items.map((electronic, index) => (
									<ElectronicCard key={electronic.id} electronic={electronic} index={index} zone={zone} />
								))}
							</DropZone>
						</section>
					);
				})}
			</div>
		</DragBoard>
	);
}

function ElectronicCard({ electronic, index, zone }: { electronic: ElectronicWithLinks; index: number; zone: Zone }) {
	const stacked = electronic.quantity > 1;
	const links = linkedNames(electronic);
	const Icon = KIND_META[electronic.kind].icon;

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
				<div
					ref={(node) => {
						ref(node);
						handleRef(node);
					}}
					data-testid="electronic-card"
					data-name={electronic.name}
					aria-label={`Drag ${electronic.name}`}
					className="animate-rise h-full cursor-grab select-none active:cursor-grabbing"
					style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
				>
					<div
						className={cn(
							"card-surface group/electronic relative flex h-full flex-col gap-2.5 rounded-[16px] p-3 transition-[box-shadow,opacity] duration-(--dur-fast) hover:shadow-(--shadow-card-hover)",
							isDragging && "opacity-50",
							isDropTarget && "ring-brand/40 ring-2",
						)}
					>
						<div className="flex items-start gap-3">
							<div className="relative shrink-0">
								{electronic.imageKey ? (
									// eslint-disable-next-line @next/next/no-img-element
									<img
										src={imageSrc(electronic.imageKey)}
										alt={electronic.name}
										loading="lazy"
										className="size-14 rounded-[13px] bg-white object-cover shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.1)]"
									/>
								) : (
									<span aria-hidden className="app-glyph text-brand inline-flex size-14 items-center justify-center rounded-[13px]">
										<Icon className="size-6" strokeWidth={1.8} />
									</span>
								)}
								{stacked && (
									<span
										data-testid="quantity-badge"
										className="raised-accent text-primary-foreground text-eyebrow absolute -right-1.5 -bottom-1.5 rounded-full px-1.5 py-0.5 tabular-nums"
									>
										×{electronic.quantity}
									</span>
								)}
							</div>
							<div className="flex min-w-0 flex-1 flex-col pt-0.5">
								<p className="text-heading truncate">{electronic.name}</p>
								<p className="text-meta text-muted-foreground truncate">
									{[electronic.brandName, electronic.model].filter(Boolean).join(" · ") || electronic.kind}
								</p>
								{electronic.acquiredAt && <p className="text-meta text-muted-foreground">Since {format(electronic.acquiredAt, "LLL y")}</p>}
							</div>
							<div
								className="-mt-1 -mr-1 flex shrink-0 items-center transition-opacity duration-(--dur-fast) sm:opacity-0 sm:group-hover/electronic:opacity-100 sm:has-[:focus-visible]:opacity-100 sm:has-[[aria-expanded=true]]:opacity-100"
								onPointerDown={(e) => e.stopPropagation()}
							>
								<EditElectronicDialog electronic={electronic} />
								<DeleteElectronicDialog electronic={electronic} />
							</div>
						</div>
						{links.length > 0 && (
							<div className="mt-auto flex flex-wrap gap-1.5">
								{links.map((name) => (
									<span key={name} className="bg-brand/10 text-brand-ink text-meta inline-flex h-6 max-w-full items-center gap-1 rounded-full px-2 font-medium">
										<Link2 className="size-3 shrink-0" />
										<span className="truncate">{name}</span>
									</span>
								))}
							</div>
						)}
					</div>
				</div>
			)}
		</Sortable>
	);
}
