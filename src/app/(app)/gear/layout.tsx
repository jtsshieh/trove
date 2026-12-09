import { Luggage, Package } from "lucide-react";
import type { Route } from "next";
import { PropsWithChildren } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { getCurrentUserSafe, isAdmin } from "@/lib/auth";

import { GEAR_TABS } from "./kinds";

export default async function GearLayout({ children }: PropsWithChildren) {
	const user = await getCurrentUserSafe();
	return (
		<AppShell
			appId="gear"
			username={user.username}
			isAdmin={isAdmin(user)}
			sections={[
				...GEAR_TABS.map(({ slug, name, icon: Icon }) => ({
					name,
					href: (slug ? `/gear/${slug}` : "/gear") as Route,
					icon: <Icon className="size-4" />,
				})),
				{ name: "Luggage", href: "/gear/luggage", icon: <Luggage className="size-4" /> },
				{ name: "Packing", href: "/gear/containers", icon: <Package className="size-4" /> },
			]}
		>
			{children}
		</AppShell>
	);
}
