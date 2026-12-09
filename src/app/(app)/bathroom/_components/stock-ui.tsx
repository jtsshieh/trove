"use client";

import type { VolumeUnitKey } from "@/lib/units";
import { Plug, SprayCan, WashingMachine, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";

import type { ItemNature } from "@/generated/prisma/enums";

import type { VariantStock } from "@/lib/domains/supplies/schemas";

import { imageSrc } from "@/lib/images";
import { INSTANT, POP } from "@/lib/motion";
import { variantSize } from "@/lib/generate-bathroom-name";
import { cn } from "@/lib/utils";

/** Each nature's icon and name, and the Inventory tab that keeps its state. */
export const NATURE: Record<
	ItemNature,
	{ icon: LucideIcon; label: string; plural: string; state: { label: string; href: "/inventory" | "/inventory/laundry" } }
> = {
	// Consumables are started and finished on the board, under the place they're kept.
	Consumable: { icon: SprayCan, label: "Consumable", plural: "Consumables", state: { label: "On the board", href: "/inventory" } },
	// A durable bathroom thing is an appliance (a toothbrush, a razor), placed and
	// checked out on the board like any other thing.
	Durable: { icon: Plug, label: "Appliance", plural: "Appliances", state: { label: "On the board", href: "/inventory" } },
	Launderable: { icon: WashingMachine, label: "Launderable", plural: "Launderables", state: { label: "Laundry", href: "/inventory/laundry" } },
};

/**
 * A product's picture: its photo when it has one, otherwise an accent-tinted tile
 * carrying the icon of its nature, so a shelf without photos still reads as color.
 */
export function ProductGlyph({ nature, imageKey, name, className }: { nature: ItemNature; imageKey?: string | null; name: string; className?: string }) {
	const Icon = NATURE[nature].icon;
	if (imageKey) {
		return (
			<span className={cn("relative block shrink-0 overflow-hidden bg-white shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.1)]", className)}>
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img src={imageSrc(imageKey)} alt={name} loading="lazy" className="size-full object-cover" />
			</span>
		);
	}
	return (
		<span aria-hidden className={cn("app-glyph text-brand inline-flex shrink-0 items-center justify-center", className)}>
			<Icon className="size-[50%]" strokeWidth={1.8} />
		</span>
	);
}

/** "Travel · 100 mL", without repeating a size the label already spells out. */
export function variantName(
	variant: { label: string | null; capacityMl: number | null; weightG?: number | null; count?: number | null },
	unit: VolumeUnitKey = "Milliliters",
): { label: string; volume: string | null } {
	const name = variant.label?.trim() || "Standard";
	const volume = variantSize({ capacityMl: variant.capacityMl, weightG: variant.weightG ?? null, count: variant.count ?? null }, unit);
	const squash = (s: string) => s.toLowerCase().replace(/\s+/g, "");
	return { label: name, volume: volume && squash(name).includes(squash(volume)) ? null : volume };
}

export type StockLevel = "in" | "low" | "out";

export function stockLevel(onHand: number): StockLevel {
	return onHand === 0 ? "out" : onHand === 1 ? "low" : "in";
}

type StockedVariant = { isRefill: boolean; stock: VariantStock };

/** A product's sealed refills, which stand in for a new bottle. */
export function refillsOnShelf(product: { variants: StockedVariant[] }) {
	return product.variants.reduce((sum, v) => sum + (v.isRefill ? v.stock.inStock : 0), 0);
}

/**
 * How well a consumable variant is stocked: what's on the shelf (open and sealed,
 * not out on a trip) plus the product's refills, so a bottle with pouches behind
 * it isn't running low. A refill has no level of its own; it counts toward its
 * bottle's.
 */
export function shelfLevel(product: { variants: StockedVariant[] }, variant: StockedVariant): StockLevel | null {
	if (variant.isRefill) return null;
	return stockLevel(variant.stock.inStock + variant.stock.open + refillsOnShelf(product));
}

const LEVEL: Record<StockLevel, { label: string; text: string; dot: string }> = {
	in: { label: "In stock", text: "text-[oklch(0.5_0.12_155)]", dot: "bg-[oklch(0.62_0.14_155)]" },
	low: { label: "Running low", text: "text-[oklch(0.5_0.13_60)]", dot: "bg-[oklch(0.72_0.15_70)]" },
	out: { label: "Out of stock", text: "text-destructive", dot: "bg-destructive" },
};

export const levelText = (level: StockLevel) => LEVEL[level].text;

/** A colored dot and a word: in stock, running low, out of stock. */
export function StockLevelTag({ level, className }: { level: StockLevel; className?: string }) {
	return (
		<span className={cn("text-meta inline-flex items-center gap-1.5 font-medium", LEVEL[level].text, className)}>
			<span className={cn("size-1.5 shrink-0 rounded-full", LEVEL[level].dot, level === "out" && "animate-pulse")} />
			{LEVEL[level].label}
		</span>
	);
}

/**
 * A number that rolls to its new value: up when it grows, down when it shrinks,
 * with a little overshoot. Reduced motion swaps it in place.
 */
export function RollingCount({ value, className, label }: { value: number; className?: string; label?: string }) {
	const reduce = useReducedMotion();
	// Remember which way the last change went (the derive-from-props pattern).
	const [seen, setSeen] = useState({ value, dir: 1 });
	if (seen.value !== value) setSeen({ value, dir: value > seen.value ? 1 : -1 });
	const dir = seen.value !== value ? (value > seen.value ? 1 : -1) : seen.dir;
	const t = reduce ? INSTANT : POP;

	return (
		<span aria-label={label} className={cn("relative inline-flex justify-center overflow-hidden tabular-nums", className)}>
			<AnimatePresence mode="popLayout" initial={false} custom={dir}>
				<motion.span
					key={value}
					custom={dir}
					variants={{
						enter: (d: number) => ({ y: reduce ? 0 : `${d * 70}%`, opacity: 0 }),
						center: { y: 0, opacity: 1 },
						exit: (d: number) => ({ y: reduce ? 0 : `${d * -70}%`, opacity: 0 }),
					}}
					initial="enter"
					animate="center"
					exit="exit"
					transition={{ y: t, opacity: { duration: reduce ? 0 : 0.12 } }}
					className="inline-block"
				>
					{value}
				</motion.span>
			</AnimatePresence>
		</span>
	);
}

/** A recessed track that holds a −/count/+ stepper. */
export function StepperTrack({ children, className }: { children: ReactNode; className?: string }) {
	return <div className={cn("recessed flex h-8 items-center gap-0.5 rounded-(--control-radius) p-0.5", className)}>{children}</div>;
}

/** The empty shelf: the nature's glyph, a title, and the way to fill it. */
export function ShelfEmpty({ nature, title, action }: { nature: ItemNature; title: string; action?: ReactNode }) {
	const Icon = NATURE[nature].icon;
	return (
		<div className="animate-rise flex flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-[color-mix(in_oklch,var(--brand)_30%,transparent)] px-6 py-16 text-center">
			<span className="app-glyph text-brand inline-flex size-12 items-center justify-center rounded-[14px]">
				<Icon className="size-6" strokeWidth={1.8} />
			</span>
			<p className="text-heading">{title}</p>
			{action}
		</div>
	);
}
