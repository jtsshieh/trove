import type { ReactNode } from "react";

import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

/** The bits of an item a cover needs. */
export interface CoverItem {
	id: string;
	imageKey: string | null;
	icon: ReactNode;
}

/**
 * Picture-forward cover for a template, like an outfit's: a tiled montage of its
 * first items (photos, or the app's icon for items without one), so every
 * template reads at a glance.
 */
export function TemplateCover({ items, fallbackIcon, className }: { items: CoverItem[]; fallbackIcon: ReactNode; className?: string }) {
	const shown = items.slice(0, 4);
	if (shown.length === 0) return <Cell icon={fallbackIcon} className={className} />;

	return (
		<div className={cn("grid gap-px overflow-hidden bg-white", shown.length === 1 ? "grid-cols-1" : "grid-cols-2", className)} aria-hidden>
			{shown.map((item, i) => (
				<Cell key={item.id} imageKey={item.imageKey} icon={item.icon} className={cn("size-full", shown.length === 3 && i === 2 && "col-span-2")} />
			))}
		</div>
	);
}

function Cell({ imageKey, icon, className }: { imageKey?: string | null; icon: ReactNode; className?: string }) {
	return (
		<div
			aria-hidden
			className={cn("relative overflow-hidden bg-[linear-gradient(160deg,var(--brand-subtle),color-mix(in_oklch,var(--brand)_12%,white))]", className)}
		>
			{imageKey ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={imageSrc(imageKey)} alt="" loading="lazy" draggable={false} className="size-full object-contain p-[6%]" />
			) : (
				<div className="text-brand/45 absolute inset-0 grid place-items-center [&_svg]:size-[30%]">{icon}</div>
			)}
		</div>
	);
}
