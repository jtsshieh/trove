import React from "react";

import { AccountMenu } from "@/components/app-shell/account-menu";
import { getCurrentUserSafe, isAdmin } from "@/lib/auth";

import { AttentionChip, CatalogGrid, MoreLinks, InventoryLink, attentionItems } from "./_home/app-cards";
import { NextTripCard, NoTripCard } from "./_home/next-trip";
import { getHomeSummary } from "./_home/summary";

/**
 * Home: the trip that's coming up, what each app holds, and anything that
 * needs you, all a click from where you'd deal with it.
 */
export default async function HomePage() {
	const [user, summary] = await Promise.all([getCurrentUserSafe(), getHomeSummary()]);
	const attention = attentionItems(summary.counts);

	return (
		<div className="home-backdrop flex h-svh w-full flex-col overflow-y-auto overscroll-y-none">
			<header className="glass-bar sticky top-0 z-[var(--z-sticky)] flex h-13 shrink-0 items-center gap-2 px-4 shadow-[0_0.5px_0_rgb(0_0_0/0.1)] sm:px-6">
				<span className="trove-mark" aria-hidden />
				<span className="text-[17px] font-bold tracking-[-0.015em]">Trove</span>
				<span className="flex-1" />
				<AccountMenu username={user.username} />
			</header>

			<main className="mx-auto flex w-full max-w-[1080px] flex-col gap-8 px-4 pt-7 pb-16 sm:px-6 sm:pt-10">
				<div className="animate-rise">
					<h1 className="text-[26px] leading-tight font-bold tracking-[-0.025em] sm:text-[30px]">Hi, {user.username}</h1>
					{attention.length > 0 ? (
						<div className="mt-2.5 flex flex-wrap items-center gap-2">
							<span className="text-muted-foreground text-[14px]">Needs you:</span>
							{attention.map((a) => (
								<AttentionChip key={a.label} item={a} />
							))}
						</div>
					) : (
						<p className="text-muted-foreground mt-1 text-[14px]">Everything's stocked and clean.</p>
					)}
				</div>

				<div className="animate-rise [animation-delay:40ms]">{summary.nextTrip ? <NextTripCard trip={summary.nextTrip} /> : <NoTripCard />}</div>

				<section aria-labelledby="home-state">
					<h2 id="home-state" className="text-muted-foreground mb-3 text-[12.5px] font-semibold">
						Inventory <span className="font-normal">· where things are, stock, laundry</span>
					</h2>
					<InventoryLink />
				</section>

				<section aria-labelledby="home-catalogs">
					<h2 id="home-catalogs" className="text-muted-foreground mb-3 text-[12.5px] font-semibold">
						Your things <span className="font-normal">· what you own and its details</span>
					</h2>
					<CatalogGrid counts={summary.counts} />
				</section>

				<section aria-labelledby="home-more">
					<h2 id="home-more" className="text-muted-foreground mb-3 text-[12.5px] font-semibold">
						More
					</h2>
					<MoreLinks upcoming={summary.counts.trips} isAdmin={isAdmin(user)} />
				</section>
			</main>
		</div>
	);
}
