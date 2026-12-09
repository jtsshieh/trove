import { PropsWithChildren } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { getCurrentUserSafe, isAdmin } from "@/lib/auth";

import { getHomeTabItems } from "./_data/fetchers";
import { HomeTabs } from "./home-tabs";

export default async function HomeLayout({ children }: PropsWithChildren) {
	const [user, items] = await Promise.all([getCurrentUserSafe(), getHomeTabItems()]);
	return (
		<AppShell appId="home" username={user.username} isAdmin={isAdmin(user)} tabs={<HomeTabs initial={items} />}>
			{children}
		</AppShell>
	);
}
