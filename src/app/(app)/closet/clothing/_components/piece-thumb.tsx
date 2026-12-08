import { Shirt } from "lucide-react";

import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

import { swatchFor } from "../constants";

/**
 * A piece's picture: its photo, or (with no photo) a paint chip of its colour on
 * the closet's accent wash, so every tile still says something about the piece.
 * Size it with `className`; the chip scales with the tile.
 */
export function PieceThumb({ imageKey, color, className }: { imageKey?: string | null; color?: string | null; className?: string }) {
	const swatch = swatchFor(color);
	return (
		<div
			aria-hidden
			className={cn("relative overflow-hidden bg-[linear-gradient(160deg,var(--brand-subtle),color-mix(in_oklch,var(--brand)_12%,white))]", className)}
		>
			{imageKey ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={imageSrc(imageKey)} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
			) : (
				<div className="absolute inset-0 grid place-items-center">
					{swatch ? (
						<span
							className="aspect-square h-[38%] rounded-full shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.18),inset_0_-6px_12px_rgb(0_0_0/0.12),0_6px_16px_-6px_rgb(0_0_0/0.3)] ring-[3px] ring-white/80"
							style={{ background: swatch }}
						/>
					) : (
						<Shirt className="size-[30%] text-brand/45" />
					)}
				</div>
			)}
		</div>
	);
}
