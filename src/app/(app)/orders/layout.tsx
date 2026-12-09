import { ChartColumn, ChartLine, ReceiptText, SearchX } from "lucide-react";
import { PropsWithChildren } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { VolumeUnitProvider } from "@/components/volume-unit";
import { getCurrentUserSafe, getUserSettings, isAdmin } from "@/lib/auth";

export default async function OrdersLayout({ children }: PropsWithChildren) {
	const [user, settings] = await Promise.all([getCurrentUserSafe(), getUserSettings()]);
	return (
		<AppShell
			appId="orders"
			username={user.username}
			isAdmin={isAdmin(user)}
			sections={[
				{ name: "Orders", href: "/orders", icon: <ReceiptText className="size-4" /> },
				{ name: "Prices", href: "/orders/prices", icon: <ChartLine className="size-4" /> },
				{ name: "Report", href: "/orders/report", icon: <ChartColumn className="size-4" /> },
				{ name: "Gaps", href: "/orders/gaps", icon: <SearchX className="size-4" /> },
			]}
		>
			{/* Bathroom sizes read in the user's volume unit, as they do in Bathroom. */}
			<VolumeUnitProvider initial={settings.volumeUnit}>
				<div className="flex w-full flex-1 justify-center">
					{/* A reading column: a receipt list reads down, not across a wide screen. */}
					<div className="flex w-full max-w-3xl flex-1 flex-col">{children}</div>
				</div>
			</VolumeUnitProvider>
		</AppShell>
	);
}
