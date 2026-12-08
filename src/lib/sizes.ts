import { ClothingCategory, SizeSystem } from "@/generated/prisma/enums";

/**
 * Clothing sizes by scale. A piece's size is stored as one canonical string in its
 * type's scale ("M", "32x30", "32", "10.5"); these are the choices and the parsing
 * between that string and the picker's parts.
 */

export const LETTER_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"] as const;
export const WAIST_SIZES = Array.from({ length: 19 }, (_, i) => String(26 + i)); // 26–44
export const INSEAM_SIZES = Array.from({ length: 11 }, (_, i) => String(26 + i)); // 26–36
export const SHOE_SIZES = Array.from({ length: 23 }, (_, i) => String(4 + i / 2)); // 4–15

export const SIZE_SYSTEM_LABEL: Record<SizeSystem, string> = {
	Letter: "S · M · L",
	WaistInseam: "Waist × inseam",
	Waist: "Waist",
	Shoe: "Shoe (US)",
	OneSize: "One size",
};

/** The scale a type uses when it has none on record (a type being typed in). */
export const DEFAULT_SIZE_SYSTEM = SizeSystem.Letter;

/** How a new type in `category` is sized until the user changes it: shoes by US size. */
export function defaultSizeSystemFor(category: ClothingCategory): SizeSystem {
	return category === ClothingCategory.Shoes ? SizeSystem.Shoe : DEFAULT_SIZE_SYSTEM;
}

/**
 * Whether a piece needs an inseam of its own: a bottom whose size doesn't carry
 * one (shorts sized S/M/L). Waist × inseam sizes already say it.
 */
export function hasOwnInseam(category: ClothingCategory | null | undefined, system: SizeSystem): boolean {
	return category === ClothingCategory.Bottom && system !== SizeSystem.WaistInseam && system !== SizeSystem.OneSize;
}

/** How an inseam in inches reads: 5 → `5"`, 8.5 → `8.5"`. */
export function displayInseam(inches: number | null | undefined): string | null {
	return inches == null ? null : `${Number(inches.toFixed(1))}"`;
}

/** Splits a stored waist × inseam size into its parts ("32x30" → ["32", "30"]). */
export function parseWaistInseam(size: string | null | undefined): [string | null, string | null] {
	const m = size?.match(/^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)$/i);
	if (m) return [m[1], m[2]];
	return [size && /^\d+$/.test(size) ? size : null, null];
}

/** The stored form of a waist × inseam size; a waist alone when the inseam is unknown. */
export function formatWaistInseam(waist: string | null, inseam: string | null): string | null {
	if (!waist) return null;
	return inseam ? `${waist}x${inseam}` : waist;
}

/** How a stored size reads ("32x30" → "32 × 30", "10.5" → "US 10.5"). */
export function displaySize(size: string | null | undefined, system: SizeSystem): string | null {
	if (system === SizeSystem.OneSize) return "One size";
	if (!size) return null;
	if (system === SizeSystem.WaistInseam) {
		const [w, i] = parseWaistInseam(size);
		return w && i ? `${w} × ${i}` : size;
	}
	if (system === SizeSystem.Shoe) return `US ${size}`;
	return size;
}

/**
 * The scale a stored size is written in, or the type's own scale when the size
 * doesn't say (no size yet, or a bare number that could be a waist or a shoe).
 */
export function sizeSystemOf(size: string | null | undefined, typeSystem: SizeSystem): SizeSystem {
	if (!size) return typeSystem;
	if (/^\d+(\.\d+)?\s*[x×]\s*\d+(\.\d+)?$/i.test(size)) return SizeSystem.WaistInseam;
	if ((LETTER_SIZES as readonly string[]).includes(size.toUpperCase())) return SizeSystem.Letter;
	if (/^\d+(\.\d+)?$/.test(size) && typeSystem !== SizeSystem.Waist && typeSystem !== SizeSystem.Shoe) {
		return Number(size) < 20 ? SizeSystem.Shoe : SizeSystem.Waist;
	}
	return typeSystem;
}
