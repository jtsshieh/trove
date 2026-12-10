"use client";

import { ChevronDown, Ellipsis, Link2, MapPin, Package, Paperclip, Unlink } from "lucide-react";
import { useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";

import { DragSource, DropZone } from "@/components/dnd";
import type { TileContent } from "@/components/tile";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { imageSrc } from "@/lib/images";
import type { Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";

import type { Row } from "./board-model";
import { entryTile } from "./entry-tile";

/** What's attached to a host, as its row lists it: things attached, and supplies put on it. */
export interface RowPart {
	key: string;
	name: string;
	/** "×2", "on since Mar 2026". */
	detail: string | null;
	/** Detach it (asks where it goes), or take a supply off (it's used up). */
	onRemove: () => void;
	removeLabel: string;
}

/** The set a row's item is in: the others' names, and one that's elsewhere ("Charger is at Dorm"). */
export interface RowSet {
	names: string[];
	apart: string | null;
}

/**
 * One item on the board as a compact row: a thumbnail, its name, then where in
 * the place it sits, its state and how many. The box on the left selects it for
 * a bulk change; anywhere else opens the item. While anything is selected, a
 * click anywhere on a row toggles it, and Shift-click selects a run. Drag a row
 * onto a place in the rail to move it there; a selected row takes the whole
 * selection with it. Drop a row on another row to attach it there. A host lists
 * what's attached under its name; a set's member wears a chip, and says when
 * another member is somewhere else.
 */
export function PlaceRow({
	row,
	selected,
	selecting,
	onToggle,
	onOpen,
	index,
	dragCount,
	parts = [],
	set,
	fits = [],
	onAttachTo,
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
	parts?: RowPart[];
	set?: RowSet | null;
	/** The devices a case or accessory goes with, for its "Fits …" line. */
	fits?: readonly string[];
	/** Pick a host to attach this to. */
	onAttachTo?: () => void;
}) {
	const tile = entryTile(row.entry, fits);
	const onRow = (event: MouseEvent) => (selecting ? onToggle(event) : onOpen());
	const [open, setOpen] = useState(false);

	return (
		<DropZone zone={{ kind: "itemRow", ownerId: row.entry.id }} accepts={ROW_ACCEPTS} className="group/drop rounded-xl">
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
							// Something dragged over it: dropping attaches it here.
							"group-data-drop-target/drop:shadow-[var(--shadow-raised),0_0_0_2px_var(--brand)] group-data-drop-target/drop:bg-accent",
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
								{parts.length > 0 && (
									<button
										type="button"
										onClick={() => setOpen(!open)}
										aria-expanded={open}
										aria-label={`${open ? "Hide" : "Show"} what's attached to ${row.label}: ${parts.map((p) => p.name).join(", ")}`}
										className="text-meta text-foreground/80 hover:text-foreground pointer-events-auto relative z-10 -ml-0.5 inline-flex max-w-full min-w-0 items-center gap-1 self-start rounded-sm px-0.5 text-left"
										data-testid="row-attached"
									>
										<Paperclip aria-hidden className="text-brand size-3 shrink-0" />
										<span className="truncate">with {parts.map((p) => p.name).join(", ")}</span>
										<ChevronDown aria-hidden className={cn("size-3 shrink-0 transition-transform", open && "rotate-180")} />
									</button>
								)}
								{set?.apart && (
									<span className="text-meta truncate text-[oklch(0.5_0.13_60)]" data-testid="set-apart">
										{set.apart}
									</span>
								)}
							</span>
							<SpotTag spots={row.spots} className="mt-0.5 justify-self-start [grid-area:spot] @sm:mt-0 @sm:ml-1 @max-md:@sm:max-w-28" />
							<span className="flex items-center gap-1 [grid-area:facts]">
								{set && set.names.length > 0 && <SetChip names={set.names} />}
								<Facts row={row} />
								{onAttachTo && (
									<span className="pointer-events-auto relative z-10" onPointerDown={(e) => e.stopPropagation()}>
										<DropdownMenu>
											<DropdownMenuTrigger
												render={<Button size="icon-sm" variant="ghost" className="text-muted-foreground -mr-1.5" aria-label={`More for ${row.label}`} />}
											>
												<Ellipsis />
											</DropdownMenuTrigger>
											<DropdownMenuContent align="end" className="min-w-44">
												<DropdownMenuItem onClick={onOpen}>
													<MapPin /> Places and history
												</DropdownMenuItem>
												<DropdownMenuItem onClick={onAttachTo}>
													<Paperclip /> Attach to…
												</DropdownMenuItem>
											</DropdownMenuContent>
										</DropdownMenu>
									</span>
								)}
							</span>
						</div>
						{open && parts.length > 0 && (
							<ul className="relative z-10 mx-3 mb-2 flex flex-col gap-0.5 border-t pt-1.5 pl-11" aria-label={`Attached to ${row.label}`}>
								{parts.map((part) => (
									<li key={part.key} className="flex min-h-8 items-center gap-2" data-testid="attached-part">
										<span className="text-meta min-w-0 flex-1 truncate">
											{part.name}
											{part.detail && <span className="text-muted-foreground"> · {part.detail}</span>}
										</span>
										<Button type="button" size="xs" variant="ghost" onClick={part.onRemove}>
											<Unlink /> {part.removeLabel}
										</Button>
									</li>
								))}
							</ul>
						)}
					</div>
				)}
			</DragSource>
		</DropZone>
	);
}

/** Rows only leave the list; nothing drops back into it. */
const ROW_ZONE: Zone = { kind: "place", ownerId: "" };

/** A row takes other rows and supplies dropped on it (to attach them, or put one on). */
const ROW_ACCEPTS = ["placeRow" as const];

/** A set's member: a small chip naming the others on hover. */
function SetChip({ names }: { names: string[] }) {
	const goes = `Goes with ${names.join(", ")}`;
	return (
		<span
			className="text-eyebrow bg-brand/10 text-brand-ink inline-flex items-center gap-0.5 rounded-full py-0.5 pr-1.5 pl-1 whitespace-nowrap"
			title={goes}
			data-testid="set-chip"
		>
			<Link2 aria-hidden className="size-3" />
			Set
			<span className="sr-only">: {goes}</span>
		</span>
	);
}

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
