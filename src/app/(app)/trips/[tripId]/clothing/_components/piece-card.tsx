"use client";

import { Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Sortable } from "@/components/dnd";
import { Tile, TileBadge } from "@/components/tile";
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { WhereUsedPopover } from "@/components/where-used-popover";
import { clothingTileContent } from "@/lib/clothing-tile";
import type { Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";

import { useDeleteClothingProvision } from "../_data/mutations";
import type { BoardProvision } from "./types";

/**
 * One draggable clothing piece in a day / outfit / section, as the shared Tile.
 * Carries its own reuse popover and an inline (modal-free) delete confirm that
 * escalates to a force-delete when the piece is reused elsewhere in the trip.
 */
export function PieceCard({
	tripId,
	provision,
	index,
	zone,
	stackCount = 1,
	reuseCount,
	provisionCount,
	places,
	onRemoved,
}: {
	tripId: string;
	provision: BoardProvision;
	index: number;
	zone: Zone;
	/** Same clothing provisioned N× in this bucket — collapses to one tile, ×N badge. */
	stackCount?: number;
	/** Placements beyond the trip's bringing count — drives the "reused ×N" badge. */
	reuseCount: number;
	/** Total placements of this piece this trip — drives the delete escalation. */
	provisionCount: number;
	places: ReactNode[];
	onRemoved: (id: string) => void;
}) {
	const content = clothingTileContent(provision.clothing);
	const name = content.label ?? content.title;

	return (
		<Sortable
			id={provision.id}
			index={index}
			type="clothing"
			zone={zone}
			// On a day, pieces and outfits share one list, so a piece must also be a
			// valid drop neighbour for an outfit being repositioned. Elsewhere
			// (outfit interior, Universal/Backup) only clothing sorts here.
			accept={zone.kind === "day" ? ["clothing", "trip-outfit"] : ["clothing"]}
		>
			{({ ref, handleRef, isDragging, isDropTarget }) => (
				// The whole tile is the drag handle; its controls stop pointer-down so
				// they stay clickable.
				<Tile
					ref={(node) => {
						ref(node);
						handleRef(node);
					}}
					content={content}
					isDragging={isDragging}
					isDropTarget={isDropTarget}
					data-testid="piece"
					data-name={name}
					data-drop-target={isDropTarget || undefined}
					aria-label={`Drag ${name}`}
					badges={
						(stackCount > 1 || reuseCount > 0) && (
							<>
								{stackCount > 1 && (
									<TileBadge tone="brand" data-testid="stack-badge" title={`${stackCount} on this day`}>
										×{stackCount}
									</TileBadge>
								)}
								<span onPointerDown={(e) => e.stopPropagation()}>
									<WhereUsedPopover reuseCount={reuseCount} placeCount={provisionCount} places={places} />
								</span>
							</>
						)
					}
					actions={
						<>
							<DeletePieceButton
								tripId={tripId}
								provisionId={provision.id}
								name={name}
								provisionCount={provisionCount}
								onRemoved={onRemoved}
								className="bg-card/85 shadow-sm backdrop-blur-sm"
							/>
						</>
					}
				/>
			)}
		</Sortable>
	);
}

function DeletePieceButton({
	tripId,
	provisionId,
	name,
	provisionCount,
	onRemoved,
	className,
}: {
	tripId: string;
	provisionId: string;
	name: string;
	provisionCount: number;
	onRemoved: (id: string) => void;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const deleteProvision = useDeleteClothingProvision(tripId);
	// Multiple placements → removing one just drops this placement; force past the
	// "used N× this trip" warning since it's shown up front.
	const multiplePlacements = provisionCount > 1;

	async function remove() {
		try {
			await deleteProvision.mutateAsync({
				id: provisionId,
				input: { force: multiplePlacements },
			});
			setOpen(false);
			onRemoved(provisionId);
		} catch {
			// onError toast already fired; keep the popover open for a retry.
		}
	}

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				render={
					<Button
						size="icon-xs"
						variant="ghost"
						aria-label={`Remove ${name}`}
						className={cn("text-muted-foreground hover:text-destructive shrink-0", className)}
					/>
				}
			>
				<Trash2 />
			</PopoverTrigger>
			<PopoverContent className="w-60" align="end">
				<PopoverHeader>
					<PopoverTitle>Remove this piece?</PopoverTitle>
				</PopoverHeader>
				<p className="text-muted-foreground text-sm">
					{multiplePlacements ? `${name} is placed ${provisionCount}× this trip. This removes just this one.` : `Remove ${name} from this trip.`}
				</p>
				<div className="flex justify-end gap-2">
					<Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
						Cancel
					</Button>
					<Button size="sm" variant="destructive" loading={deleteProvision.isPending} onClick={remove}>
						Remove
					</Button>
				</div>
			</PopoverContent>
		</Popover>
	);
}
