import { PropsWithChildren } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { VolumeUnitProvider } from "@/components/volume-unit";
import { getCurrentUserSafe, getUserSettings, isAdmin } from "@/lib/auth";

import { getBathroomTabData } from "./_data/fetchers";
import { BathroomTabs } from "./bathroom-tabs";
import { categoryMap, usedCategories } from "./categories";

export default async function BathroomLayout({ children }: PropsWithChildren) {
	const [user, settings, { products, types }] = await Promise.all([getCurrentUserSafe(), getUserSettings(), getBathroomTabData()]);
	const used = [...usedCategories(products, categoryMap(types))];
	return (
		<AppShell appId="bathroom" username={user.username} isAdmin={isAdmin(user)} tabs={<BathroomTabs initial={used} />}>
			<VolumeUnitProvider initial={settings.volumeUnit}>{children}</VolumeUnitProvider>
		</AppShell>
	);
}
