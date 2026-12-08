"use client";

import type { ReactNode } from "react";

import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

/**
 * A piece of packing gear in its library: the card is both the drag source and
 * the button that opens its editor.
 */
export function GearCard({
	cardRef,
	name,
	imageKey,
	quantity,
	meta,
	icon,
	isDragging,
	delay,
	testId,
	onOpen,
}: {
	cardRef: (node: HTMLElement | null) => void;
	name: string;
	imageKey: string | null;
	quantity: number;
	meta?: ReactNode;
	icon: ReactNode;
	isDragging: boolean;
	delay: number;
	testId: string;
	onOpen: () => void;
}) {
	return (
		<button
			ref={cardRef}
			type="button"
			onClick={onOpen}
			aria-label={`Edit ${name}`}
			data-testid={testId}
			data-name={name}
			style={{ animationDelay: `${delay}ms` }}
			className={cn(
				"group/gear card-surface relative flex animate-rise cursor-pointer flex-col overflow-hidden rounded-xl text-left outline-none select-none",
				"transition-[box-shadow,transform,opacity] duration-(--dur-fast) ease-(--ease-out) hover-hover:hover:-translate-y-0.5 hover-hover:hover:shadow-(--shadow-card-hover) focus-visible:shadow-[var(--shadow-card),var(--focus-ring)] active:scale-[0.98]",
				isDragging && "opacity-40",
			)}
		>
			<div className="relative aspect-square w-full overflow-hidden bg-[linear-gradient(160deg,var(--brand-subtle),color-mix(in_oklch,var(--brand)_12%,white))]">
				{imageKey ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={imageSrc(imageKey)} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
				) : (
					<div className="absolute inset-0 grid place-items-center text-brand/45 [&_svg]:size-1/4 [&_svg]:stroke-[1.5]">{icon}</div>
				)}
				{quantity > 1 && (
					<span
						data-testid="quantity-badge"
						className="raised-accent absolute top-2 right-2 rounded-full px-1.5 py-px text-meta font-semibold text-primary-foreground tabular-nums"
					>
						×{quantity}
					</span>
				)}
			</div>
			<div className="flex flex-col gap-0.5 px-2.5 pt-2 pb-2.5">
				<span className="line-clamp-2 text-label">{name}</span>
				{meta && <span className="text-meta text-muted-foreground">{meta}</span>}
			</div>
		</button>
	);
}
