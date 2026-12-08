import { Shirt } from "lucide-react";
import type { ReactNode } from "react";

import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

const SIZES = {
	chip: { image: "size-10 rounded-lg", label: "truncate text-sm" },
	panel: { image: "size-12 rounded-lg", label: "truncate text-sm" },
} as const;

/**
 * A thumbnail and a name, for lists that are not drag-and-drop boards (packing
 * checklists, pickers, headers). Boards use the Tile instead. `show` drops the
 * picture or the text when a caller already shows the other.
 */
export function ItemDisplay({
	name,
	imageKey,
	fallbackIcon,
	size = "chip",
	show = "both",
	meta,
	className,
}: {
	name: string;
	imageKey?: string | null;
	fallbackIcon?: ReactNode;
	size?: keyof typeof SIZES;
	show?: "both" | "image" | "text";
	meta?: ReactNode;
	className?: string;
}) {
	const s = SIZES[size];

	return (
		<div className={cn("flex min-w-0 items-center gap-2.5", className)}>
			{show !== "text" && (
				<div className={cn("bg-muted text-muted-foreground relative flex shrink-0 items-center justify-center overflow-hidden", s.image)}>
					{imageKey ? (
						// eslint-disable-next-line @next/next/no-img-element
						<img src={imageSrc(imageKey)} alt={name} loading="lazy" className="size-full object-cover" />
					) : (
						(fallbackIcon ?? <Shirt className="size-1/2 opacity-40" />)
					)}
				</div>
			)}
			{show !== "image" && (
				<div className="flex min-w-0 flex-col">
					<span className={s.label}>{name}</span>
					{meta && <span className="text-muted-foreground truncate text-xs">{meta}</span>}
				</div>
			)}
		</div>
	);
}
