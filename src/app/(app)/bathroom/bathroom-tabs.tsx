"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { SectionTabs } from "@/components/app-shell/app-shell";
import type { BathroomCategory } from "@/generated/prisma/enums";

import { bathroomProductsQueryOptions, bathroomTypesQueryOptions } from "./_data/queries";
import { ALL_TAB, CATEGORIES, CATEGORY_META, categoryMap, tabHref, usedCategories, visibleTabs } from "./categories";

/**
 * The catalog's tabs, leaving out categories with nothing in them. The layout's
 * server read draws them first; the cached products and types take over once
 * they load, so a tab appears as soon as its first product is added.
 */
export function BathroomTabs({ initial }: { initial: BathroomCategory[] }) {
	const pathname = usePathname();
	const used = useCachedUsed();
	const current = CATEGORIES.find((c) => tabHref(c) === pathname) ?? null;
	return (
		<SectionTabs
			sections={visibleTabs(used ?? new Set(initial), current).map((tab) => {
				const { name, icon: Icon } = tab ? CATEGORY_META[tab] : ALL_TAB;
				return { name, href: tabHref(tab), icon: <Icon className="size-4" /> };
			})}
		/>
	);
}

/**
 * The categories in use, read from the cache without starting a query of its
 * own: the tabs render above the page's hydration boundary, and a query made
 * here first would keep the page from picking up its streamed prefetch.
 */
function useCachedUsed() {
	const client = useQueryClient();
	const products = useSyncExternalStore(
		(onChange) => client.getQueryCache().subscribe(onChange),
		() => client.getQueryData(bathroomProductsQueryOptions.queryKey),
		() => undefined,
	);
	const types = useSyncExternalStore(
		(onChange) => client.getQueryCache().subscribe(onChange),
		() => client.getQueryData(bathroomTypesQueryOptions.queryKey),
		() => undefined,
	);
	return products && types ? usedCategories(products, categoryMap(types)) : undefined;
}
