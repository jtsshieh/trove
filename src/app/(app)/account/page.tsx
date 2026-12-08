import { PageTitle } from "@/components/app-shell/header-slots";
import React from "react";

import { getUserSettings } from "@/lib/auth";

import { getCurrentUserSafe } from "./_data/fetchers";
import { DeleteAccountCard, PasswordCard, PreferencesCard, UsernameCard } from "./account-settings-cards";
import { AuthCard } from "./auth-card";

export default async function UserSettingsPage() {
	const [user, settings] = await Promise.all([getCurrentUserSafe(), getUserSettings()]);

	return (
		<div className="flex w-full justify-center">
			<div className="w-full max-w-3xl">
				<PageTitle>Account Settings</PageTitle>
				<div className="flex w-full flex-col gap-8 md:gap-10">
					<UsernameCard user={user} />
					<PreferencesCard volumeUnit={settings.volumeUnit} />
					<PasswordCard />
					<AuthCard />
					<DeleteAccountCard />
				</div>
			</div>
		</div>
	);
}
