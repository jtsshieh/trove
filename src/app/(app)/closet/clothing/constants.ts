export const colors = ["Black", "Grey", "Light Grey", "Dark Grey", "White", "Beige", "Brown", "Cream", "Light Blue", "Blue", "Dark Blue", "Red", "Teal"];

/** A paint chip for each colour name, so a piece without a photo still shows its colour. */
const swatches: Record<string, string> = {
	black: "oklch(0.24 0.005 270)",
	grey: "oklch(0.62 0.006 270)",
	gray: "oklch(0.62 0.006 270)",
	"light grey": "oklch(0.82 0.004 270)",
	"light gray": "oklch(0.82 0.004 270)",
	"dark grey": "oklch(0.42 0.006 270)",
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

/** The chip for a colour name, or undefined when it isn't a colour we know. */
export function swatchFor(color: string | null | undefined): string | undefined {
	return color ? swatches[color.trim().toLowerCase()] : undefined;
}
