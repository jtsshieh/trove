import { BottleHolds, BottleStyle } from "@/generated/prisma/enums";

/** How a travel bottle dispenses, as its pickers name it. */
export const STYLE_LABELS: Record<BottleStyle, string> = {
	[BottleStyle.Squeeze]: "Squeeze",
	[BottleStyle.Spray]: "Spray",
	[BottleStyle.CreamJar]: "Cream jar",
	[BottleStyle.Pump]: "Pump",
};

/** The thickest product a bottle takes, as its pickers name it. */
export const HOLDS_LABELS: Record<BottleHolds, string> = {
	[BottleHolds.Liquid]: "Liquids only",
	[BottleHolds.Gel]: "Gels and liquids",
	[BottleHolds.Cream]: "Creams, gels and liquids",
};
