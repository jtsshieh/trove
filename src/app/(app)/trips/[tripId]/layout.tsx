import { notFound } from "next/navigation";
import React, { ReactNode, Suspense } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { DisplayModeProvider } from "@/components/display-mode";
import { getCurrentUserSafe, getUserSettings, isAdmin } from "@/lib/auth";

import { getTrip } from "./_data/fetchers";
import { TripDates, TripHeaderSkeleton, TripModeStepper, TripSwitcher, TripTabs } from "./trip-header";

/**
 * The trip viewer: Trips' two-row header with the trip folded into it. Row 1 is
 * `Trips ⌄ / trip name ⌄`, the dates and the Provision → Pack → Audit steps; row 2
 * is the tabs for the trip's mode, plus the page's actions.
 *
 * Only the cheap reads (user, settings) are awaited. Each trip-dependent piece of
 * the header streams in its own <Suspense> over the same cache()d getTrip, so
 * opening a trip never blocks on the DB.
 */
export default async function TripViewerLayout({ children, params }: { children: ReactNode; params: Promise<{ tripId: string }> }) {
	const { tripId } = await params;
	const [settings, user] = await Promise.all([getUserSettings(), getCurrentUserSafe()]);

	return (
		<AppShell
			appId="trips"
			tone="planner"
			username={user.username}
			isAdmin={isAdmin(user)}
			title={
				<Suspense fallback={<TripHeaderSkeleton part="title" />}>
					<WithTrip tripId={tripId} render={(trip) => <TripSwitcher trip={trip} />} />
				</Suspense>
			}
			meta={
				<Suspense fallback={<TripHeaderSkeleton part="meta" />}>
					<WithTrip tripId={tripId} render={(trip) => <TripDates trip={trip} />} />
				</Suspense>
			}
			trailing={
				<Suspense fallback={<TripHeaderSkeleton part="stepper" />}>
					<WithTrip tripId={tripId} render={(trip) => <TripModeStepper trip={trip} />} />
				</Suspense>
			}
			tabs={
				<Suspense fallback={<TripHeaderSkeleton part="tabs" />}>
					<WithTrip tripId={tripId} render={(trip) => <TripTabs trip={trip} />} />
				</Suspense>
			}
			contentClassName="app-canvas flex min-h-0 flex-1 overflow-hidden"
		>
			<DisplayModeProvider initial={settings.displayMode}>
				<div className="bg-surface-sunken flex min-h-0 flex-1 flex-col overflow-y-auto scroll-smooth p-4 sm:p-8">{children}</div>
			</DisplayModeProvider>
		</AppShell>
	);
}

/** Awaits the cache()d trip (one DB hit per request) and renders one header piece. */
async function WithTrip({ tripId, render }: { tripId: string; render: (trip: NonNullable<Awaited<ReturnType<typeof getTrip>>>) => ReactNode }) {
	const trip = await getTrip(tripId);
	if (!trip) return notFound();
	return render(trip);
}
