import { Bath, Eye, LayoutGrid, Package, Scissors, Smile, Sparkles, type LucideIcon } from "lucide-react";
import type { Route } from "next";

import { BathroomCategory } from "@/generated/prisma/enums";

/**
 * Each category's tab, in tab order, with its types in the order their sections
 * show. A type the user adds later goes after these, by name.
 */
export const CATEGORY_META: Record<BathroomCategory, { slug: string; name: string; icon: LucideIcon; types: readonly string[] }> = {
	[BathroomCategory.Skincare]: { slug: "skincare", name: "Skincare", icon: Sparkles, types: ["Moisturizer", "Sunscreen", "Face Cleanser", "Acne Patches"] },
	[BathroomCategory.OralCare]: {
		slug: "oral-care",
		name: "Oral care",
		icon: Smile,
		types: ["Toothbrush", "Brush Heads", "Toothpaste", "Mouthwash", "Retainer Care"],
	},
	[BathroomCategory.HairBody]: { slug: "hair-body", name: "Hair & body", icon: Bath, types: ["Body Wash", "Conditioner", "Deodorant", "Hand Soap"] },
	[BathroomCategory.Shaving]: { slug: "shaving", name: "Shaving", icon: Scissors, types: ["Razor", "Razor Blades", "Shave Cream"] },
	[BathroomCategory.EyeCare]: { slug: "eye-care", name: "Eye care", icon: Eye, types: ["Contact Lens Care"] },
	[BathroomCategory.Other]: { slug: "other", name: "Other", icon: Package, types: [] },
};

export const CATEGORIES = Object.values(BathroomCategory);

/** A tab: All (`null`) or one category. */
export type BathroomTab = BathroomCategory | null;

export const ALL_TAB = { name: "All", icon: LayoutGrid };

export const tabHref = (tab: BathroomTab) => (tab ? `/bathroom/${CATEGORY_META[tab].slug}` : "/bathroom") as Route;

/** The category a type files under; no type, or one the user hasn't made, is Other. */
export function categoryOf(typeName: string | null | undefined, categoryByType: ReadonlyMap<string, BathroomCategory>): BathroomCategory {
	return (typeName && categoryByType.get(typeName)) || BathroomCategory.Other;
}

/** Sorts a category's type names: its usual types first, in their usual order, then the rest by name. */
export function compareTypes(category: BathroomCategory) {
	const known = CATEGORY_META[category].types;
	const rank = (name: string) => {
		const i = known.indexOf(name);
		return i === -1 ? known.length : i;
	};
	return (a: string, b: string) => rank(a) - rank(b) || a.localeCompare(b);
}

/** Who goes where: each type name's category. */
export const categoryMap = (types: readonly { name: string; category: BathroomCategory }[]) => new Map(types.map((t) => [t.name, t.category]));

/**
 * The categories with a product of their own. An accessory files with the
 * product it goes with, so it counts there; archived products don't count.
 */
export function usedCategories(
	products: readonly { id: string; typeName: string | null; forId: string | null; archivedAt: Date | string | null }[],
	categoryByType: ReadonlyMap<string, BathroomCategory>,
): Set<BathroomCategory> {
	const byId = new Map(products.map((p) => [p.id, p]));
	return new Set(products.filter((p) => !p.archivedAt).map((p) => categoryOf(((p.forId && byId.get(p.forId)) || p).typeName, categoryByType)));
}

/** The tabs worth showing: All, any category with products, and the one being looked at. */
export function visibleTabs(used: ReadonlySet<BathroomCategory>, current: BathroomTab): BathroomTab[] {
	return [null, ...CATEGORIES.filter((c) => c === current || used.has(c))];
}
