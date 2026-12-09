import type { Route } from "next";
import { PropsWithChildren } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { getCurrentUserSafe, isAdmin } from "@/lib/auth";

import { ELECTRONICS_TABS } from "./kinds";

export default async function ElectronicsLayout({ children }: PropsWithChildren) {
	const user = await getCurrentUserSafe();
	return (
		<AppShell
			appId="electronics"
			username={user.username}
			isAdmin={isAdmin(user)}
			sections={ELECTRONICS_TABS.map(({ slug, name, icon: Icon }) => ({
				name,
				href: (slug ? `/electronics/${slug}` : "/electronics") as Route,
				icon: <Icon className="size-4" />,
			}))}
		>
			{children}
		</AppShell>
	);
}
