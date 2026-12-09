import { Backpack, Bath, Cpu, FileText, Map, MapPin, Receipt, Settings, Shield, Shirt, Sofa, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import type { CSSProperties } from "react";

export interface AppAccent {
	/** Saturated accent (oklch) for icons/active states/buttons. */
	base: string;
	/** Tint (oklch) for subtle backgrounds. */
	subtle: string;
}

/** Static registry of the apps. `launcher: false` hides it from the launcher grid
 * (but it still has shell chrome + an accent, e.g. Account). */
export interface AppDef {
	id: string;
	name: string;
	description: string;
	icon: LucideIcon;
	href: Route;
	accent: AppAccent;
	/**
	 * Where the app sits in the switcher. Catalogs hold what you own and its details;
	 * Inventory is the one app that changes its state (where it is, how much is left,
	 * what's dirty, what's out); Plans use your things.
	 */
	group: AppGroup;
	adminOnly?: boolean;
	launcher?: boolean;
}

export type AppGroup = "catalog" | "inventory" | "plans" | "system";

export const APPS: AppDef[] = [
	{
		id: "closet",
		group: "catalog",
		name: "Closet",
		description: "Your clothing, outfits, and packing gear.",
		icon: Shirt,
		href: "/closet",
		accent: { base: "oklch(0.52 0.16 270)", subtle: "oklch(0.95 0.025 270)" },
	},
	{
		id: "bathroom",
		group: "catalog",
		name: "Bathroom",
		description: "Toiletries, appliances, and towels.",
		icon: Bath,
		href: "/bathroom",
		accent: { base: "oklch(0.62 0.11 230)", subtle: "oklch(0.95 0.03 230)" },
	},
	{
		id: "electronics",
		group: "catalog",
		name: "Electronics",
		description: "Devices, cables, power banks, and accessories.",
		icon: Cpu,
		href: "/electronics",
		accent: { base: "oklch(0.55 0.15 145)", subtle: "oklch(0.95 0.03 145)" },
	},
	{
		id: "gear",
		group: "catalog",
		name: "Gear",
		description: "Water bottles, sunglasses, umbrellas, and other everyday things.",
		icon: Backpack,
		href: "/gear",
		accent: { base: "oklch(0.6 0.13 55)", subtle: "oklch(0.95 0.035 60)" },
	},
	{
		id: "home",
		group: "catalog",
		name: "Home",
		description: "Furniture, kitchenware, appliances, linens, and tools.",
		icon: Sofa,
		href: "/home",
		accent: { base: "oklch(0.5 0.08 75)", subtle: "oklch(0.95 0.02 75)" },
	},
	{
		id: "inventory",
		group: "inventory",
		name: "Inventory",
		description: "Where everything is, what's in stock, what needs washing, and what's checked out.",
		icon: MapPin,
		href: "/inventory",
		accent: { base: "oklch(0.52 0.11 160)", subtle: "oklch(0.95 0.03 160)" },
	},
	{
		id: "documents",
		group: "catalog",
		name: "Documents",
		description: "Your important documents to pack.",
		icon: FileText,
		href: "/documents",
		accent: { base: "oklch(0.58 0.16 25)", subtle: "oklch(0.95 0.03 25)" },
	},
	{
		id: "orders",
		group: "catalog",
		name: "Orders",
		description: "What you bought, where and for how much, and what's missing a receipt.",
		icon: Receipt,
		href: "/orders",
		accent: { base: "oklch(0.54 0.14 330)", subtle: "oklch(0.95 0.03 330)" },
	},
	{
		id: "trips",
		group: "plans",
		name: "Trips",
		description: "Plan, provision, and pack for your trips.",
		icon: Map,
		href: "/trips",
		accent: { base: "oklch(0.6 0.12 195)", subtle: "oklch(0.95 0.035 195)" },
	},
	{
		id: "admin",
		group: "system",
		name: "Admin",
		description: "Manage users and the system.",
		icon: Shield,
		href: "/admin",
		accent: { base: "oklch(0.64 0.14 65)", subtle: "oklch(0.95 0.04 70)" },
		adminOnly: true,
	},
	{
		id: "account",
		group: "system",
		name: "Account",
		description: "Your profile and settings.",
		icon: Settings,
		href: "/account",
		accent: { base: "oklch(0.45 0.03 260)", subtle: "oklch(0.95 0.012 260)" },
		launcher: false,
	},
];

export const LAUNCHER_APPS = APPS.filter((a) => a.launcher !== false);

export function getApp(id: string): AppDef | undefined {
	return APPS.find((a) => a.id === id);
}

/** Inline CSS-var overrides that re-theme the `brand` AND `primary` color roles for
 * an app, so accents propagate to icons, active tabs, and main (primary) buttons. */
export function accentStyle(accent: AppAccent): CSSProperties {
	return {
		"--brand": accent.base,
		"--brand-subtle": accent.subtle,
		// Derived from the accent; repeated here so a scoped accent recomputes them.
		"--brand-ink": `color-mix(in oklch, ${accent.base} 72%, black)`,
		"--accent": `color-mix(in oklch, ${accent.base} 9%, white)`,
		"--accent-foreground": `color-mix(in oklch, ${accent.base} 62%, black)`,
		"--brand-foreground": "oklch(0.985 0 0)",
		"--ring-brand": accent.base,
		"--primary": accent.base,
		"--primary-foreground": "oklch(0.985 0 0)",
		"--ring": accent.base,
	} as CSSProperties;
}

/** The same overrides as a `:root` rule, so dialogs, menus and popovers (which
 * portal out of the shell) take the current app's accent too. */
export function accentRootCss(accent: AppAccent): string {
	const vars = Object.entries(accentStyle(accent))
		.map(([k, v]) => `${k}:${v}`)
		.join(";");
	return `:root{${vars}}`;
}
