import { imageSrc } from "./images";

/**
 * Built-in brandmarks for well-known brands, served from public/brand-logos. A
 * brand's own uploaded logo (Brand.logoKey) always wins; these only fill the gap so
 * common brands show a mark without any setup. Keys are normalized brand names.
 */
const BUILT_IN: Record<string, string> = {
	"abercrombie & fitch": "abercrombie-fitch.svg",
	"abercrombie and fitch": "abercrombie-fitch.svg",
	"banana republic": "banana-republic.svg",
	burton: "burton.svg",
	champion: "champion.svg",
	lululemon: "lululemon.svg",
	"lululemon athletica": "lululemon.svg",
	nike: "nike.svg",
	"the north face": "thenorthface.svg",
	"north face": "thenorthface.svg",
	salomon: "salomon.svg",
	uniqlo: "uniqlo.svg",
	"vineyard vines": "vineyardvines.png",
};

const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/** The URL of a brand's mark: its uploaded logo, else a built-in one, else null. */
export function brandLogoSrc(brand: { name?: string | null; logoKey?: string | null } | null | undefined): string | null {
	if (!brand) return null;
	if (brand.logoKey) return imageSrc(brand.logoKey);
	const file = brand.name ? BUILT_IN[normalize(brand.name)] : undefined;
	return file ? `/brand-logos/${file}` : null;
}
