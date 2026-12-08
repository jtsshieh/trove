import { Map } from "lucide-react";

import { AppShell } from "@/components/app-shell/app-shell";
import { InShellNotFound } from "@/components/not-found-panel";
import { getCurrentUserSafe, isAdmin } from "@/lib/auth";

import { TRIP_PLANNER_SECTIONS } from "./trip-planner-sections";

// A trip that doesn't exist (deleted, or someone else's). The trip layout is what
// throws, so this renders in its place, with the trips list's shell.
export default async function TripNotFound() {
	const user = await getCurrentUserSafe();
	return (
		<AppShell appId="trips" tone="planner" username={user.username} isAdmin={isAdmin(user)} sections={TRIP_PLANNER_SECTIONS}>
			<InShellNotFound
				icon={Map}
				title="Trip not found"
				description="It may have been deleted, or the link is out of date."
				href="/trips"
				linkLabel="Back to Trips"
			/>
		</AppShell>
	);
}
