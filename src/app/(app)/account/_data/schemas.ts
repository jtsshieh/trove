import { z } from "zod";

import { ProvisionView, TileStyle, VolumeUnit } from "@/generated/prisma/enums";

export const updateUserSettingsSchema = z.object({
	defaultProvisionView: z.nativeEnum(ProvisionView).optional(),
	tileStyle: z.nativeEnum(TileStyle).optional(),
	volumeUnit: z.nativeEnum(VolumeUnit).optional(),
});

export const changeUsernameSchema = z.object({
	username: z.string(),
});

export const createUserSchema = z.object({
	username: z.string(),
	password: z.string(),
});

export type UpdateUserSettingsInput = z.infer<typeof updateUserSettingsSchema>;
