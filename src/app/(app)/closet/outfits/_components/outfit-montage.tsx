"use client";

import { PieceThumb } from "@/app/(app)/closet/clothing/_components/piece-thumb";
import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

/** The bits of a piece a cover needs. */
export interface MontagePiece {
	id: string;
	imageKey: string | null;
	color: string | null;
	colorHex?: string | null;
}

/**
 * Picture-forward cover for an outfit: its cover photo when it has one,
 * otherwise a tiled montage of the pieces (photos, or paint chips of their
 * colors), so every outfit reads at a glance.
 */
export function OutfitMontage({ imageKey, pieces, className }: { imageKey?: string | null; pieces: MontagePiece[]; className?: string }) {
	if (imageKey) {
		return (
			<div className={cn("relative overflow-hidden bg-white", className)} aria-hidden>
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img src={imageSrc(imageKey)} alt="" loading="lazy" draggable={false} className="size-full object-contain" />
			</div>
		);
	}

	const shown = pieces.slice(0, 4);
	if (shown.length === 0) return <PieceThumb className={className} />;

	return (
		<div className={cn("grid gap-px overflow-hidden bg-white", shown.length === 1 ? "grid-cols-1" : "grid-cols-2", className)} aria-hidden>
			{shown.map((piece, i) => (
				<PieceThumb
					key={piece.id}
					imageKey={piece.imageKey}
					color={piece.color}
					hex={piece.colorHex}
					className={cn("size-full", shown.length === 3 && i === 2 && "col-span-2")}
				/>
			))}
		</div>
	);
}
