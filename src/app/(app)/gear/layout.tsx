import { Backpack } from "lucide-react";
import { PropsWithChildren } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { getCurrentUserSafe, isAdmin } from "@/lib/auth";

export default async function GearLayout({ children }: PropsWithChildren) {
	const user = await getCurrentUserSafe();
	return (
		<AppShell
			appId="gear"
			username={user.username}
			isAdmin={isAdmin(user)}
			sections={[
				{
					name: "Gear",
					href: "/gear",
					icon: <Backpack className="size-4" />,
				},
			]}
		>
			{children}
		</AppShell>
	);
}
