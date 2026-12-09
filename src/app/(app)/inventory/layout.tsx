import { History, LogOut, MapPin, Search, SprayCan, WashingMachine } from "lucide-react";
import { PropsWithChildren } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { VolumeUnitProvider } from "@/components/volume-unit";
import { getCurrentUserSafe, getUserSettings, isAdmin } from "@/lib/auth";

export default async function InventoryLayout({ children }: PropsWithChildren) {
	const [user, settings] = await Promise.all([getCurrentUserSafe(), getUserSettings()]);
	return (
		<AppShell
			appId="inventory"
			username={user.username}
			isAdmin={isAdmin(user)}
			// The board's place list and items scroll on their own, side by side.
			desktopFillPaths={["/inventory"]}
			sections={[
				{ name: "Board", href: "/inventory", icon: <MapPin className="size-4" /> },
				{ name: "Stock", href: "/inventory/stock", icon: <SprayCan className="size-4" /> },
				{ name: "Laundry", href: "/inventory/laundry", icon: <WashingMachine className="size-4" /> },
				{ name: "Out", href: "/inventory/out", icon: <LogOut className="size-4" /> },
				{ name: "History", href: "/inventory/history", icon: <History className="size-4" /> },
				{ name: "Find", href: "/inventory/search", icon: <Search className="size-4" /> },
			]}
		>
			{/* Stock sizes read in the user's volume unit, as they did in Bathroom. */}
			<VolumeUnitProvider initial={settings.volumeUnit}>{children}</VolumeUnitProvider>
		</AppShell>
	);
}
