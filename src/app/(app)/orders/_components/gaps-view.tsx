"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AppChip } from "@/components/app-chip";
import { HeaderActions, HeaderMeta } from "@/components/app-shell/header-slots";
import { Tile, TileList, type TileContent } from "@/components/tile";
import { TileStyleToggle } from "@/components/tile-style";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { useVolumeUnit } from "@/components/volume-unit";
import { bathroomTileContent } from "@/lib/bathroom-tile";

import type { AppItem, OrderApp, OrderGaps } from "../_data/api";
import { orderGapsQueryOptions } from "../_data/queries";
import { itemHref, lineTile, orderAppDef } from "./lines";

export function GapsContent() {
	return (
		<Suspense fallback={<GapsSkeleton />}>
			<GapsData />
		</Suspense>
	);
}

function GapsData() {
	const { data } = useSuspenseQuery(orderGapsQueryOptions);
	return <GapsView gaps={data} />;
}

interface GapEntry {
	id: string;
	content: TileContent;
	href: Route;
}

/** Each app's items with no order line, in that app's own order, as its own tiles. */
function GapsView({ gaps }: { gaps: OrderGaps }) {
	const unit = useVolumeUnit();
	const entries = (items: AppItem[]): GapEntry[] => items.map((i) => ({ id: i.item.id, content: lineTile(i, unit), href: itemHref(i) }));
	const sections: [OrderApp, GapEntry[]][] = [
		["closet", entries(gaps.closet.map((item) => ({ app: "closet", item })))],
		["electronics", entries(gaps.electronics.map((item) => ({ app: "electronics", item })))],
		["gear", entries(gaps.gear.map((item) => ({ app: "gear", item })))],
		["containers", entries(gaps.containers.map((item) => ({ app: "containers", item })))],
		["home", entries(gaps.home.map((item) => ({ app: "home", item })))],
		["bathroom", gaps.bathroom.map((p) => ({ id: p.id, content: bathroomTileContent(p, p.sizeUnit ?? unit), href: "/bathroom" as Route }))],
	];
	const total = sections.reduce((n, [, items]) => n + items.length, 0);
	const { luggage, documents } = gaps.untracked;

	return (
		<div className="flex flex-col gap-8">
			<HeaderMeta>{total} without an order</HeaderMeta>
			<HeaderActions>
				<TileStyleToggle />
			</HeaderActions>
			<p className="text-body text-muted-foreground max-w-2xl">
				Things you own that no order line points to. Add the order in the item's own app and it leaves this list. A used-up supply counts once it has any batch.
			</p>
			{total === 0 && <EmptyState icon={<CircleCheck />} title="Every item has an order" />}
			{sections.map(([appId, items]) => {
				const app = orderAppDef(appId);
				return (
					<section key={appId} aria-labelledby={`gaps-${appId}`} data-testid={`gaps-${appId}`}>
						<h2 id={`gaps-${appId}`} className="text-heading mb-2.5 flex items-center gap-2 px-1">
							<AppChip app={app} className="size-5 rounded-[6px]" />
							{app.name}
							<span className="text-meta text-muted-foreground font-normal tabular-nums">{items.length || "None missing"}</span>
						</h2>
						{items.length > 0 && (
							<TileList columns>
								{items.map((g, i) => (
									<Link
										key={g.id}
										href={g.href}
										aria-label={`${g.content.label ?? g.content.title}, open in ${app.name}`}
										className="block rounded-[0.875rem] outline-none focus-visible:shadow-[var(--focus-ring)]"
									>
										<Tile
											content={g.content}
											className="animate-rise cursor-pointer active:cursor-pointer"
											style={{ animationDelay: `${Math.min(i, 12) * 20}ms` }}
										/>
									</Link>
								))}
							</TileList>
						)}
					</section>
				);
			})}
			<p className="text-meta text-muted-foreground">
				Luggage ({luggage}) and documents ({documents}) keep no orders, so they aren't checked.
			</p>
		</div>
	);
}

function GapsSkeleton() {
	return (
		<div className="flex flex-col gap-8">
			{Array.from({ length: 2 }).map((_, g) => (
				<div key={g}>
					<Skeleton className="mb-3 h-5 w-32" />
					<div className="flex flex-wrap gap-3">
						{Array.from({ length: 6 }).map((_, i) => (
							<Skeleton key={i} className="h-43 w-32 rounded-[14px]" />
						))}
					</div>
				</div>
			))}
		</div>
	);
}
