"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { SectionTabs } from "@/components/app-shell/app-shell";

import { furnitureQueryOptions } from "./_data/queries";
import { HOME_TABS, tabHref, visibleTabs } from "./kinds";

type TabItem = Parameters<typeof visibleTabs>[0][number];

/**
 * Home's tabs, leaving out the ones with nothing in them. The layout's server
 * read draws them first; the item list takes over once it loads, so a tab
 * appears as soon as its first item is added.
 */
export function HomeTabs({ initial }: { initial: TabItem[] }) {
	const pathname = usePathname();
	const data = useCachedItems();
	const current = HOME_TABS.find((t) => tabHref(t.slug) === pathname)?.slug ?? null;
	return (
		<SectionTabs
			sections={visibleTabs(data ?? initial, current).map(({ slug, name, icon: Icon }) => ({
				name,
				href: tabHref(slug),
				icon: <Icon className="size-4" />,
			}))}
		/>
	);
}

/**
 * The page's item list, read from the cache without starting a query of its
 * own: the tabs render above the page's hydration boundary, and a query made
 * here first would keep the page from picking up its streamed prefetch.
 */
function useCachedItems() {
	const client = useQueryClient();
	return useSyncExternalStore(
		(onChange) => client.getQueryCache().subscribe(onChange),
		() => client.getQueryData(furnitureQueryOptions.queryKey),
		() => undefined,
	);
}
