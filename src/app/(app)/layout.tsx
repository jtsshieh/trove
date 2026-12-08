import { redirect } from "next/navigation";
import { PropsWithChildren } from "react";

import { TileStyleProvider } from "@/components/tile-style";
import { getCurrentUser, getUserSettings } from "@/lib/auth";
import { prisma } from "@/lib/db.server";

/**
 * Authed gate for every app + the launcher. Sends first-run visitors to /setup.
 * Also hands every app the user's tile style, so items look the same everywhere.
 */
export default async function AppLayout({ children }: PropsWithChildren) {
	const user = await getCurrentUser();
	if (!user) {
		if ((await prisma.user.count()) === 0) redirect("/setup");
		redirect("/sign-in");
	}
	const settings = await getUserSettings();
	return <TileStyleProvider initial={settings.tileStyle}>{children}</TileStyleProvider>;
}
