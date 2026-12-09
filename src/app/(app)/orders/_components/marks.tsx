import type { CSSProperties } from "react";

import type { TileContent } from "@/components/tile";
import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

/** A retailer's mark on a white chip, or its initial when there's no logo. */
export function RetailerMark({ name, logo, className }: { name: string; logo: string | null; className?: string }) {
	return (
		<span
			aria-hidden
			className={cn(
				"grid size-10 shrink-0 place-items-center overflow-hidden rounded-[11px] shadow-[0_0_0_0.5px_rgb(0_0_0/0.12),0_1px_2px_rgb(0_0_0/0.06)]",
				// Brandmarks are drawn for a light ground, so the chip stays white.
				logo ? "bg-white p-1.5" : "bg-brand-subtle text-brand-ink text-[15px] font-semibold",
				className,
			)}
		>
			{logo ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={logo} alt="" draggable={false} className="size-full object-contain" />
			) : (
				name.trim().charAt(0).toUpperCase() || "?"
			)}
		</span>
	);
}

/** An item's photo as a small square on a tint of its color, the way a tile shows it. */
export function Thumb({ content, className }: { content: TileContent; className?: string }) {
	return (
		<span
			title={content.label ?? content.title}
			style={{ "--sw": content.swatch ?? "var(--border)" } as CSSProperties}
			className={cn(
				"text-muted-foreground relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-[color-mix(in_oklch,var(--sw)_16%,var(--card))] shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.08)]",
				className,
			)}
		>
			{content.imageKey ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={imageSrc(content.imageKey)} alt="" loading="lazy" draggable={false} className="size-full object-contain p-0.5" />
			) : (
				<span className="flex size-1/2 items-center justify-center opacity-40 [&_svg]:size-full">{content.fallbackIcon}</span>
			)}
		</span>
	);
}
