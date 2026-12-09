/**
 * Color families: what names, filters and groups a piece. A piece's exact shade
 * lives beside it (`colorName`, the maker's colorway, and `colorHex`).
 */
export const colors = [
	"Black",
	"Gray",
	"Light Gray",
	"Dark Gray",
	"White",
	"Cream",
	"Beige",
	"Brown",
	"Light Blue",
	"Blue",
	"Dark Blue",
	"Navy",
	"Teal",
	"Green",
	"Olive",
	"Red",
	"Pink",
	"Purple",
	"Orange",
	"Yellow",
];

/** A paint chip for each color name, so a piece without a photo still shows its color. */
const swatches: Record<string, string> = {
	// Away's Coast: a muted blue-gray.
	coast: "oklch(0.6 0.035 235)",
	"coast blue": "oklch(0.6 0.035 235)",
	black: "oklch(0.24 0.005 270)",
	gray: "oklch(0.62 0.006 270)",
	"light gray": "oklch(0.82 0.004 270)",
	"dark gray": "oklch(0.42 0.006 270)",
	white: "oklch(0.99 0 0)",
	beige: "oklch(0.86 0.045 80)",
	brown: "oklch(0.47 0.07 55)",
	cream: "oklch(0.95 0.03 90)",
	"light blue": "oklch(0.82 0.07 235)",
	blue: "oklch(0.55 0.15 255)",
	"dark blue": "oklch(0.34 0.1 260)",
	navy: "oklch(0.3 0.09 260)",
	red: "oklch(0.56 0.19 25)",
	teal: "oklch(0.58 0.09 195)",
	green: "oklch(0.56 0.12 150)",
	olive: "oklch(0.55 0.08 115)",
	pink: "oklch(0.8 0.09 0)",
	yellow: "oklch(0.88 0.13 95)",
	purple: "oklch(0.5 0.15 300)",
	orange: "oklch(0.7 0.16 55)",
};

/**
 * The chip for a piece: its exact shade when one is set, otherwise its family's
 * paint chip, or undefined when the family isn't one we know.
 */
export function swatchFor(color: string | null | undefined, hex?: string | null): string | undefined {
	if (hex) return hex;
	return color ? swatches[color.trim().toLowerCase()] : undefined;
}
