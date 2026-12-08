"use client";

import type { ReactNode } from "react";

import { Tile, TileBadge } from "@/components/tile";

/**
 * A piece of packing gear in its library, as the shared Tile: the tile is both
 * the drag source and the button that opens its editor.
 */
export function GearCard({
	cardRef,
	name,
	imageKey,
	flipImageKey,
	quantity,
	meta,
	icon,
	isDragging,
	isDropTarget,
	delay,
	testId,
	onOpen,
}: {
	cardRef: (node: HTMLElement | null) => void;
	name: string;
	imageKey: string | null;
	/** The second photo, shown on hover. */
	flipImageKey?: string | null;
	quantity: number;
	meta?: ReactNode;
	icon: ReactNode;
	isDragging: boolean;
	isDropTarget?: boolean;
	delay: number;
	testId: string;
	onOpen: () => void;
}) {
	return (
		<Tile
			ref={cardRef}
			content={{ title: name, subtitle: meta, imageKey, flipImageKey, fallbackIcon: icon }}
			isDragging={isDragging}
			isDropTarget={isDropTarget}
			role="button"
			tabIndex={0}
			aria-label={`Edit ${name}`}
			data-testid={testId}
			data-name={name}
			onClick={onOpen}
			onKeyDown={(e) => {
				if (e.key === "Enter") onOpen();
			}}
			style={{ animationDelay: `${delay}ms` }}
			className="animate-rise focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] outline-none"
			badges={
				quantity > 1 && (
					<TileBadge data-testid="quantity-badge" tone="brand">
						×{quantity}
					</TileBadge>
				)
			}
		/>
	);
}
