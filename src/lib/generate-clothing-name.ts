import type { Clothing } from "@/generated/prisma/client";

/**
 * A piece's full name: its colorway or style when it has one ("Dunes"), else its
 * color family ("White"), then brand, line, type and detail.
 */
export function generateClothingName({
	color,
	colorName,
	brandName,
	brandLine,
	typeName,
	modifier,
}: Pick<Clothing, "color" | "brandName" | "brandLine" | "typeName" | "modifier"> & { colorName?: string | null }) {
	const arr = [];
	arr.push(colorName || color, brandName);
	if (brandLine) arr.push(brandLine);
	arr.push(typeName);
	if (modifier) arr.push(`(${modifier})`);
	return arr.join(" ");
}
