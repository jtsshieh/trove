import type { BathroomProduct, BathroomVariant } from "@/generated/prisma/client";

import { formatVolume, type VolumeUnitKey } from "./units";

type Named = Pick<BathroomProduct, "brandName" | "line" | "name" | "scent">;

/**
 * A product's full name, the way it reads on the bottle: brand, line, scent, then
 * what it is ("La Roche-Posay Toleriane Double Repair Face Moisturizer",
 * "Native Sea Salt & Cedar Body Wash").
 */
export function generateBathroomName({ brandName, line, name, scent }: Named) {
	return [brandName, line, scent, name].filter(Boolean).join(" ");
}

type Sized = Pick<BathroomVariant, "capacityMl" | "weightG" | "count">;

const G_PER_OZ = 28.3495;
const trim = (n: number, decimals: number) => parseFloat(n.toFixed(decimals)).toString();

/**
 * A variant's size, in the user's unit: "100 mL" or "3.4 fl oz" for what's
 * measured by volume, "23 g" or "0.8 oz" by weight, and "96 ct" for a pack.
 */
export function variantSize({ capacityMl, weightG, count }: Sized, unit: VolumeUnitKey = "Milliliters"): string | null {
	const parts: string[] = [];
	if (capacityMl != null) parts.push(formatVolume(capacityMl, unit));
	else if (weightG != null) parts.push(unit === "FluidOunces" ? `${trim(weightG / G_PER_OZ, 1)} oz` : `${trim(weightG, 0)} g`);
	if (count != null) parts.push(`${count} ct`);
	return parts.length ? parts.join(" · ") : null;
}

/** "Travel · 100 mL", without repeating a size the label already spells out. */
export function variantLabel(variant: Sized & Pick<BathroomVariant, "label">, unit: VolumeUnitKey = "Milliliters"): string | null {
	const size = variantSize(variant, unit);
	const label = variant.label?.trim() || null;
	if (!label) return size;
	if (!size) return label;
	const squash = (s: string) => s.toLowerCase().replace(/\s+/g, "");
	return squash(label).includes(squash(size)) ? label : `${label} · ${size}`;
}
