"use client";

import { CoatHanger } from "@phosphor-icons/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { format, isToday } from "date-fns";

import { DropZone, Sortable } from "@/components/dnd";
import { Button } from "@/components/ui/button";
import { TileList } from "@/components/tile";
import { ProvisionSection } from "@/generated/prisma/enums";
import type { Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";

import { useCreateAdHocTripOutfit } from "../_data/mutations";
import { AddPieces } from "./add-pieces";
import { AddNoteButton, DayNote } from "./day-note-field";
import { OutfitGroup } from "./outfit-group";
import type { BoardOutfit, BoardProvision, RenderPiece } from "./types";

/**
 * The same clothing provisioned multiple times on one day (or one outfit) collapses
 * into a single stack: one tile (the representative provision) with a ×N badge.
 * Dragging the tile still moves one unit; the rest stay put as the count.
 */
export interface PieceStack {
	rep: BoardProvision;
	count: number;
}

/**
 * One entry in a day's single interleaved list: either a loose clothing stack or an
 * outfit grouping (with its own pieces). Their array order IS the on-screen order, so
 * an outfit can sit anywhere among the loose pieces.
 */
export type DayEntry = { kind: "piece"; stack: PieceStack } | { kind: "outfit"; outfit: BoardOutfit; pieces: PieceStack[] };

export interface DayBucket {
	day: Date;
	/** Canonical day key (local-midnight ISO) shared with the board's zone ids. */
	key: string;
	note: string;
	entries: DayEntry[];
}

/**
 * One day on the board (shared by the list and calendar views): the date with the
 * day's actions (add pieces, add an outfit, add a note), the note, then the day's
 * single interleaved list of outfits and pieces. The whole card is the drop zone.
 */
export function DayColumn({
	tripId,
	bucket,
	variant,
	renderPiece,
	muted,
}: {
	tripId: string;
	bucket: DayBucket;
	variant: "calendar" | "list";
	renderPiece: RenderPiece;
	muted?: boolean;
}) {
	const { day, key, note, entries } = bucket;
	const [editingNote, setEditingNote] = useState(false);
	const looseZone: Zone = { kind: "day", ownerId: key };
	const isEmpty = entries.length === 0;
	const today = isToday(day);
	const isCalendar = variant === "calendar";
	const label = format(day, "EEE, MMM d");
	const pieceCount = entries.reduce((n, e) => n + (e.kind === "piece" ? e.stack.count : e.pieces.reduce((m, s) => m + s.count, 0)), 0);

	if (muted) {
		// Out-of-trip padding cell — only meaningful in the md+ grid layout, where
		// it keeps weekday alignment. Hidden in the narrow stacked layout.
		return <div aria-hidden className="border-brand/10 hidden min-h-24 rounded-2xl border border-dashed md:block" />;
	}

	return (
		<div data-testid="day-column" data-day={format(day, "yyyy-MM-dd")} className="h-full min-w-0">
			<DropZone
				zone={looseZone}
				accepts={["clothing", "outfit", "trip-outfit"]}
				className={cn(
					"group/day card-surface flex h-full flex-col gap-2 rounded-2xl transition-[background-color,box-shadow] duration-(--dur-fast) ease-(--ease-out)",
					isCalendar ? "p-2.5 md:p-1.5" : "p-2.5",
					// The list lays a day out as a row on wider screens: date | pieces | actions.
					!isCalendar && "sm:p-3 md:grid md:grid-cols-[5.5rem_minmax(0,1fr)_auto] md:items-start md:gap-x-3",
					today && "shadow-[var(--shadow-card),0_0_0_1.5px_var(--brand)]",
					"data-[drop-target]:bg-accent data-[drop-target]:shadow-[var(--shadow-card-hover),0_0_0_1.5px_var(--brand)]",
				)}
			>
				<div className={cn("flex min-h-6 items-center gap-1", !isCalendar && "md:contents")}>
					<div
						className={cn("flex min-w-0 flex-1 items-baseline gap-1.5 px-0.5", !isCalendar && "md:col-start-1 md:row-start-1 md:flex-col md:gap-0.5 md:pt-1")}
					>
						<span className={cn("text-eyebrow uppercase", today ? "text-brand-ink" : "text-muted-foreground", isCalendar && "md:hidden")}>
							{format(day, "EEE")}
						</span>
						<span className={cn("text-heading tabular-nums", today && "text-brand-ink")}>
							{isCalendar ? (
								<>
									<span className="md:hidden">{format(day, "MMM d")}</span>
									<span className="hidden md:inline">{format(day, "d")}</span>
								</>
							) : (
								format(day, "MMM d")
							)}
						</span>
						{!isEmpty && !isCalendar && (
							<span className="text-meta text-muted-foreground truncate">{pieceCount === 1 ? "1 piece" : `${pieceCount} pieces`}</span>
						)}
					</div>
					<div className={cn("flex items-center gap-0.5", !isCalendar && "md:col-start-3 md:row-start-1 md:pt-1")}>
						{/* Secondary actions surface on hover (always shown on touch). */}
						<div className="hover-hover:opacity-0 hover-hover:group-hover/day:opacity-100 flex items-center gap-0.5 transition-opacity duration-(--dur-fast) focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100">
							{!note && !editingNote && <AddNoteButton onClick={() => setEditingNote(true)} />}
							<AddOutfitButton tripId={tripId} day={day} />
						</div>
						{/* An empty day's slot is its add button; only filled days need this one. */}
						{!isEmpty && <AddPieces target={{ section: ProvisionSection.Day, day }} label={label} />}
					</div>
				</div>

				<div className={cn("flex min-w-0 flex-1 flex-col gap-2", !isCalendar && "md:col-start-2 md:row-start-1")}>
					<DayNote tripId={tripId} day={day} note={note} editing={editingNote} onEditingChange={setEditingNote} />

					{/* The day is ONE interleaved list: loose pieces and outfit groups, each
					    positioned by its shared rank so outfits aren't pinned to the top. */}
					{isEmpty ? (
						<EmptySlot day={day} label={label} />
					) : (
						<TileList columns={!isCalendar} className="flex-1">
							{entries.map((entry, i) => {
								if (entry.kind === "outfit") {
									const zone: Zone = { kind: "outfit", ownerId: entry.outfit.id };
									return (
										<Sortable key={entry.outfit.id} id={entry.outfit.id} index={i} type="trip-outfit" zone={looseZone} accept={["trip-outfit"]}>
											{({ ref, handleRef, isDragging }) => (
												<OutfitGroup
													outfit={entry.outfit}
													zone={zone}
													count={entry.pieces.length}
													columns={!isCalendar}
													dragRef={ref}
													handleRef={handleRef}
													isDragging={isDragging}
													className="col-span-full w-full"
												>
													{entry.pieces.map((s, j) => renderPiece(s.rep, j, zone, s.count))}
												</OutfitGroup>
											)}
										</Sortable>
									);
								}
								return renderPiece(entry.stack.rep, i, looseZone, entry.stack.count);
							})}
						</TileList>
					)}
				</div>
			</DropZone>
		</div>
	);
}

/**
 * An empty day: one quiet dashed slot that is both where a drag lands and a button
 * that opens the add picker.
 */
function EmptySlot({ day, label }: { day: Date; label: string }) {
	return (
		<AddPieces
			target={{ section: ProvisionSection.Day, day }}
			label={label}
			trigger={
				<button
					type="button"
					data-testid="day-empty"
					className="text-meta text-muted-foreground hover:text-brand-ink hover:border-brand/40 hover:bg-accent focus-visible:border-brand/50 border-brand/20 flex min-h-13 w-full flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed outline-none transition-colors duration-(--dur-fast)"
				>
					<Plus className="size-3.5" />
					Add clothes
				</button>
			}
		/>
	);
}

function AddOutfitButton({ tripId, day }: { tripId: string; day: Date }) {
	const createOutfit = useCreateAdHocTripOutfit(tripId);
	return (
		<Button
			size="icon-xs"
			variant="ghost"
			data-testid="add-outfit"
			aria-label="Add outfit"
			title="New outfit on this day"
			loading={createOutfit.isPending}
			onClick={() => {
				void createOutfit.mutateAsync({ day });
			}}
			className="text-muted-foreground shrink-0"
		>
			{!createOutfit.isPending && <CoatHanger weight="bold" />}
		</Button>
	);
}
