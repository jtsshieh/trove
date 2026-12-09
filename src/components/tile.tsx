"use client";

import { Package } from "lucide-react";
import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from "react";

import { useTileStyle } from "@/components/tile-style";
import { TileStyle } from "@/generated/prisma/enums";
import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

/**
 * What a tile shows. One shape for every item that can be dragged: a piece of
 * clothing, an essential, a container or a suitcase.
 */
export interface TileContent {
	/** The short, distinguishing name ("Commission", "Toiletry Kit"). */
	title: string;
	/** The second line ("Black · Chinos", "Packing cube"). */
	subtitle?: ReactNode;
	/** The full name, for the tooltip and screen readers. Defaults to the title. */
	label?: string;
	imageKey?: string | null;
	/** A second photo (the back) a card turns to on hover. */
	flipImageKey?: string | null;
	/** Shown in place of a photo. */
	fallbackIcon?: ReactNode;
	/** A CSS color: the line under a card's photo, the rail on a row. */
	swatch?: string | null;
	/** A brandmark image URL (see brandLogoSrc) and the brand's name. */
	brandLogo?: string | null;
	brandName?: string | null;
}

/** A card's fixed footprint, so tiles never change size between places. */
export const CARD_WIDTH = "w-32";

/**
 * The one drag-and-drop tile, in the user's style (or `variant`):
 * - Cards: a fixed 128 × 172 card. The photo on a soft tint of the piece's color,
 *   a color line under it, the brandmark in the photo's top-left corner, badges
 *   top-right, then the title and subtitle.
 * - Rows: a 52px row that fills its column. A color rail, a thumbnail with the
 *   brandmark on its corner, two lines, then badges and actions.
 *
 * The tile is only the surface: the caller wraps it in a Sortable or DragSource and
 * passes the drag ref and state through. `badges` always show; `actions` show on
 * hover (always on touch) and must stop pointer-down so they don't start a drag.
 */
export function Tile({
	content,
	variant,
	badges,
	actions,
	isDragging,
	isDropTarget,
	dimmed,
	ref,
	className,
	style,
	...rest
}: {
	content: TileContent;
	variant?: TileStyle;
	badges?: ReactNode;
	actions?: ReactNode;
	isDragging?: boolean;
	isDropTarget?: boolean;
	dimmed?: boolean;
	ref?: Ref<HTMLDivElement>;
} & Omit<HTMLAttributes<HTMLDivElement>, "content">) {
	const contextStyle = useTileStyle();
	const rows = (variant ?? contextStyle) === TileStyle.Rows;
	const { title, subtitle, label = title, swatch } = content;
	const vars = { "--sw": swatch ?? "var(--border)", ...style } as CSSProperties;

	const surface = cn(
		"group/tile raised hover-hover:hover:shadow-[var(--shadow-raised-hover)] relative cursor-grab select-none transition-[box-shadow,opacity,transform] duration-(--dur-fast) ease-(--ease-out) active:scale-[0.97] active:cursor-grabbing",
		isDragging && "drag-lift",
		isDropTarget && "shadow-[var(--shadow-raised),0_0_0_1.5px_var(--brand)]",
		dimmed && "opacity-60",
	);

	if (rows) {
		return (
			<div
				ref={ref}
				title={label}
				data-tile="row"
				style={vars}
				className={cn(surface, "flex h-13 w-full min-w-0 items-center gap-2.5 overflow-hidden rounded-xl pr-1.5", className)}
				{...rest}
			>
				{/* The full name for screen readers (and text search); the short lines below are visual only. */}
				<span className="sr-only">{label}</span>
				<span aria-hidden className="w-1.5 self-stretch bg-(--sw) shadow-[inset_-0.5px_0_0_rgb(0_0_0/0.12)]" />
				<span className="relative shrink-0">
					<Photo content={content} className="size-10 rounded-lg" />
					<BrandMark content={content} small />
				</span>
				<span aria-hidden className="flex min-w-0 flex-1 flex-col">
					<span className="text-label truncate font-semibold">{title}</span>
					{subtitle && <span className="text-meta text-muted-foreground truncate">{subtitle}</span>}
				</span>
				{badges && <span className="flex shrink-0 items-center gap-1">{badges}</span>}
				{actions && <Actions>{actions}</Actions>}
			</div>
		);
	}

	return (
		<div
			ref={ref}
			title={label}
			data-tile="card"
			style={vars}
			className={cn(surface, CARD_WIDTH, "flex h-43 shrink-0 flex-col rounded-[0.875rem] p-1.5", className)}
			{...rest}
		>
			{/* The full name for screen readers (and text search); the short lines below are visual only. */}
			<span className="sr-only">{label}</span>
			<div className="relative">
				<Photo content={content} flip className="h-27.5 w-full rounded-t-[0.625rem]" />
				<span aria-hidden className="block h-1 rounded-b-[3px] bg-(--sw) shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.12)]" />
				<BrandMark content={content} />
				{badges && <span className="absolute top-1.5 right-1.5 flex items-center gap-1">{badges}</span>}
				{actions && <Actions className="absolute right-1 bottom-2.5">{actions}</Actions>}
			</div>
			<span aria-hidden className="text-label mt-1.5 truncate px-0.5 font-semibold">
				{title}
			</span>
			{subtitle && (
				<span aria-hidden className="text-meta text-muted-foreground truncate px-0.5">
					{subtitle}
				</span>
			)}
		</div>
	);
}

function Photo({ content, flip, className }: { content: TileContent; flip?: boolean; className?: string }) {
	const { imageKey, flipImageKey, fallbackIcon, title } = content;
	return (
		<div
			className={cn(
				"text-muted-foreground relative flex items-center justify-center overflow-hidden bg-[color-mix(in_oklch,var(--sw)_16%,var(--card))]",
				className,
			)}
		>
			{imageKey ? (
				<>
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img src={imageSrc(imageKey)} alt={title} loading="lazy" draggable={false} className="size-full object-contain p-1" />
					{flip && flipImageKey && (
						// eslint-disable-next-line @next/next/no-img-element
						<img
							src={imageSrc(flipImageKey)}
							alt=""
							aria-hidden
							loading="lazy"
							draggable={false}
							className="hover-hover:group-hover/tile:opacity-100 absolute inset-0 size-full bg-[inherit] object-contain p-1 opacity-0 transition-opacity duration-(--dur-fast)"
						/>
					)}
				</>
			) : (
				<span className="flex size-1/2 items-center justify-center opacity-40 [&_svg]:size-full">{fallbackIcon ?? <Package />}</span>
			)}
		</div>
	);
}

function BrandMark({ content, small }: { content: TileContent; small?: boolean }) {
	if (!content.brandLogo) return null;
	return (
		<span
			title={content.brandName ?? undefined}
			className={cn(
				// Brandmarks are drawn for a light ground, so the chip stays white in dark mode too.
				"absolute grid place-items-center overflow-hidden bg-white shadow-[0_0_0_0.5px_rgb(0_0_0/0.14),0_1px_2px_rgb(0_0_0/0.08)]",
				small ? "-top-1 -left-1 size-4.5 rounded-[5px] p-0.5" : "top-1.5 left-1.5 size-6 rounded-[7px] p-[3px]",
			)}
		>
			{/* eslint-disable-next-line @next/next/no-img-element */}
			<img src={content.brandLogo} alt={content.brandName ?? ""} draggable={false} className="size-full min-h-0 min-w-0 object-contain" />
		</span>
	);
}

function Actions({ children, className }: { children: ReactNode; className?: string }) {
	return (
		<span
			onPointerDown={(e) => e.stopPropagation()}
			className={cn(
				"hover-hover:opacity-0 hover-hover:group-hover/tile:opacity-100 flex shrink-0 items-center gap-0.5 transition-opacity duration-(--dur-fast) focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100",
				className,
			)}
		>
			{children}
		</span>
	);
}

/** The small count/state pill tiles share ("×3", "2 left", "used"). */
export function TileBadge({ children, tone = "plain", className, ...rest }: { tone?: "plain" | "brand" | "muted" } & HTMLAttributes<HTMLSpanElement>) {
	return (
		<span
			className={cn(
				"text-eyebrow rounded-full px-1.5 py-0.5 tabular-nums shadow-[0_0_0_0.5px_rgb(0_0_0/0.12)]",
				tone === "brand" && "bg-brand text-brand-foreground",
				tone === "plain" && "bg-card text-foreground",
				tone === "muted" && "bg-muted text-muted-foreground",
				className,
			)}
			{...rest}
		>
			{children}
		</span>
	);
}

/** A placeholder the size of a tile in the user's style, for loading states. */
export function TileSkeleton() {
	const rows = useTileStyle() === TileStyle.Rows;
	return <span aria-hidden className={cn("bg-muted animate-pulse", rows ? "h-13 w-full rounded-xl" : cn(CARD_WIDTH, "h-43 shrink-0 rounded-[0.875rem]"))} />;
}

/**
 * The layout classes for a set of tiles in the user's style: a wrap of fixed
 * cards, or a column of rows (a grid of row columns with `columns`). For a list
 * that's also a drop zone, which renders its own element.
 */
export function useTileListClass(columns?: boolean) {
	const rows = useTileStyle() === TileStyle.Rows;
	return rows ? (columns ? "grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-1.5" : "flex flex-col gap-1.5") : "flex flex-wrap content-start gap-2";
}

/** Lays out a set of tiles: a wrap of fixed cards, or a column of rows. */
export function TileList({ children, className, columns }: { children: ReactNode; className?: string; columns?: boolean }) {
	return <div className={cn(useTileListClass(columns), className)}>{children}</div>;
}
