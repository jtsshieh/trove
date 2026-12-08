import { cache } from "react";

import { prisma } from "@/lib/db.server";

import { ProvisionView, TileStyle, VolumeUnit } from "@/generated/prisma/enums";

import { getCurrentUserSafe } from "./current-user";

export interface UserSettingsDTO {
	defaultProvisionView: ProvisionView;
	tileStyle: TileStyle;
	volumeUnit: VolumeUnit;
}

/** Display/view preferences, with defaults so a missing row needs no write. */
export const getUserSettings = cache(async (): Promise<UserSettingsDTO> => {
	const user = await getCurrentUserSafe();
	const settings = await prisma.userSettings.findUnique({
		where: { userId: user.id },
	});
	return {
		defaultProvisionView: settings?.defaultProvisionView ?? ProvisionView.List,
		tileStyle: settings?.tileStyle ?? TileStyle.Cards,
		volumeUnit: settings?.volumeUnit ?? VolumeUnit.Milliliters,
	};
});
