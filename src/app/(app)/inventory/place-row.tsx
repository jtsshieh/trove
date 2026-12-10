"use client";

import { MapPin, Package } from "lucide-react";
import type { CSSProperties, MouseEvent, ReactNode } from "react";

import { DragSource } from "@/components/dnd";
import type { TileContent } from "@/components/tile";
import { Checkbox } from "@/components/ui/checkbox";
import { imageSrc } from "@/lib/images";
import type { Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";

import type { Row } from "./board-model";
import { entryTile } from "./entry-tile";

/**
 * One item on the board as a compact row: a thumbnail, its name, then where in
 * the place it sits, its state and how many. The box on the left selects it for
 * a bulk change; anywhere else opens the item. While anything is selected, a
 * click anywhere on a row toggles it, and Shift-click selects a run. Drag a row
 * onto a place in the rail to move it there; a selected row takes the whole
 * selection with it.
 */
export function PlaceRow({
	row,
	selected,
	selecting,
	onToggle,
	onOpen,
	index,
	dragCount,
}: {
	row: Row;
	selected: boolean;
	/** Anything is selected, so a click on the row toggles it instead of opening it. */
	selecting: boolean;
	onToggle: (event: { shiftKey: boolean }) => void;
	onOpen: () => void;
	index: number;
	/** How many rows a drag of this one carries (the selection, when it's selected). */
	dragCount: number;
}) {
	const tile = entryTile(row.entry);
	const onRow = (event: MouseEvent) => (selecting ? onToggle(event) : onOpen());

	return (
		<DragSource id={row.key} type="placeRow" zone={ROW_ZONE} handle>
			{({ ref, handleRef, isDragging }) => (
				<div
					ref={ref}
					data-testid="place-row"
					data-item-id={row.entry.id}
					data-selected={selected || undefined}
					data-dragging={isDragging || undefined}
					style={{ animationDelay: `${Math.min(index, 18) * 14}ms` }}
					className={cn(
						// A container: the row lays out by its own width, not the window's, as the board's panes squeeze it.
						"group/row raised animate-rise @container relative min-w-0 rounded-xl transition-[box-shadow,background] duration-(--dur-fast) ease-(--ease-out)",
						"hover-hover:hover:shadow-[var(--shadow-raised-hover)] has-[>button:active]:scale-[0.99]",
						// As variants, so they win over `raised`'s own shadow and fill.
						"data-selected:bg-accent data-selected:bg-none data-selected:shadow-[var(--shadow-raised),0_0_0_1.5px_var(--brand)]",
						"data-dragging:z-50 data-dragging:cursor-grabbing data-dragging:shadow-[var(--shadow-card-hover)]",
					)}
				>
					{isDragging && dragCount > 1 && (
						<span className="raised-accent text-eyebrow text-primary-foreground absolute -top-2 -right-2 z-20 grid h-5 min-w-5 place-items-center rounded-full px-1.5 tabular-nums">
							{dragCount}
						</span>
					)}
					{/* The row's main action sits under everything; the box above it selects. */}
					<button
						type="button"
						ref={handleRef}
						onClick={onRow}
						aria-label={selecting ? `${selected ? "Deselect" : "Select"} ${row.label}` : `Open ${row.label}`}
						className="absolute inset-0 rounded-xl outline-none focus-visible:shadow-[var(--focus-ring)]"
					/>
					{/* Narrow, the spot tag drops under the name so the name keeps its room. */}
					<div
						className={cn(
							"pointer-events-none grid min-h-14 grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-2.5 py-1.5 pr-3 pl-1",
							"[grid-template-areas:'check_thumb_text_facts'_'check_thumb_spot_facts']",
							"@sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] @sm:[grid-template-areas:'check_thumb_text_spot_facts']",
						)}
					>
						{/* The box stays a click: pressing it never starts a drag. */}
						<span className="pointer-events-auto relative z-10 grid size-9 place-items-center [grid-area:check]" onPointerDown={(e) => e.stopPropagation()}>
							<Checkbox
								checked={selected}
								onClick={(e) => {
									e.preventDefault();
									onToggle(e);
								}}
								aria-label={`Select ${row.label}`}
							/>
						</span>
						<Thumb content={tile} className="[grid-area:thumb]" />
						<span className="flex min-w-0 flex-col [grid-area:text]">
							<span className="text-label truncate font-semibold">{tile.title}</span>
							<span className="text-meta text-muted-foreground truncate">{tile.subtitle}</span>
						</span>
						<SpotTag spots={row.spots} className="mt-0.5 justify-self-start [grid-area:spot] @sm:mt-0 @sm:ml-1 @max-md:@sm:max-w-28" />
						<span className="flex items-center [grid-area:facts]">
							<Facts row={row} />
						</span>
					</div>
				</div>
			)}
		</DragSource>
	);
}

/** Rows only leave the list; nothing drops back into it. */
const ROW_ZONE: Zone = { kind: "place", ownerId: "" };

/** The short facts at a row's end: how many. */
function Facts({ row }: { row: Row }) {
	const facts: ReactNode[] = [];
	if (row.quantity > 1)
		facts.push(
			<span key="qty" className="text-label text-muted-foreground min-w-6 text-right tabular-nums">
				×{row.quantity}
			</span>,
		);
	return facts;
}

/**
 * Which spot inside the viewed place holds it ("Closet", "Bedroom › Dresser"): a
 * pin tag of its own, so the row's color and type line stays as it is. More than
 * one spot reads "Closet +1", with all of them on hover.
 */
export function SpotTag({ spots, className }: { spots: string[]; className?: string }) {
	if (spots.length === 0) return null;
	const [first, ...rest] = spots;
	return (
		<span
			className={cn(
				"text-eyebrow text-muted-foreground inline-flex max-w-36 min-w-0 items-center gap-1 rounded-full bg-(--fill-recessed) py-0.5 pr-2 pl-1.5 whitespace-nowrap",
				className,
			)}
			title={spots.join(", ")}
			data-testid="spot-tag"
		>
			<MapPin aria-hidden className="size-3 shrink-0" />
			<span className="min-w-0 truncate">{first.split(" › ").at(-1)}</span>
			{rest.length > 0 && <span className="shrink-0 tabular-nums">+{rest.length}</span>}
			<span className="sr-only">, in {spots.join(", ")}</span>
		</span>
	);
}

export function Chip({ children, tone }: { children: ReactNode; tone: "brand" | "muted" | "late" }) {
	return (
		<span
			className={cn(
				"text-eyebrow rounded-full px-2 py-0.5 whitespace-nowrap tabular-nums",
				tone === "brand" && "bg-brand/12 text-brand-ink",
				tone === "muted" && "bg-(--fill-recessed) text-muted-foreground",
				tone === "late" && "bg-destructive/10 text-destructive",
			)}
		>
			{children}
		</span>
	);
}

/** The item's photo on a soft tint of its color, with the brandmark on its corner, as the tiles draw it. */
export function Thumb({ content, className }: { content: TileContent; className?: string }) {
	const { imageKey, fallbackIcon, title, swatch, brandLogo, brandName } = content;
	return (
		<span className={cn("pointer-events-none relative shrink-0", className)} style={{ "--sw": swatch ?? "var(--border)" } as CSSProperties}>
			<span className="text-muted-foreground flex size-10 items-center justify-center overflow-hidden rounded-lg bg-[color-mix(in_oklch,var(--sw)_16%,var(--card))] shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.06)]">
				{imageKey ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={imageSrc(imageKey)} alt={title} loading="lazy" draggable={false} className="size-full object-contain p-0.5" />
				) : (
					<span className="flex size-1/2 items-center justify-center opacity-40 [&_svg]:size-full">{fallbackIcon ?? <Package />}</span>
				)}
			</span>
			{brandLogo && (
				<span
					title={brandName ?? undefined}
					className="absolute -top-1 -left-1 grid size-4.5 place-items-center overflow-hidden rounded-[5px] bg-white p-0.5 shadow-[0_0_0_0.5px_rgb(0_0_0/0.14),0_1px_2px_rgb(0_0_0/0.08)]"
				>
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img src={brandLogo} alt={brandName ?? ""} draggable={false} className="size-full min-h-0 min-w-0 object-contain" />
				</span>
			)}
		</span>
	);
}
