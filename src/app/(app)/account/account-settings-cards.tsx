"use client";

import { useRouter } from "next/navigation";
import React, { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { VolumeUnitProvider, VolumeUnitToggle } from "@/components/volume-unit";
import { ApiError } from "@/lib/api/errors";
import type { VolumeUnit } from "@/generated/prisma/enums";
import { toast } from "sonner";

import { changePassword, changeUsername, deleteUser } from "./_data/api";
import type { UserDTO } from "./_data/fetchers";
import { SettingsRow, SettingsSection } from "./_components/settings";

export function PreferencesCard({ volumeUnit }: { volumeUnit: VolumeUnit }) {
	return (
		<SettingsSection title="Preferences" index={1}>
			<SettingsRow label="Volume unit" description="Bottle sizes and the liquids limit.">
				<VolumeUnitProvider initial={volumeUnit}>
					<VolumeUnitToggle />
				</VolumeUnitProvider>
			</SettingsRow>
		</SettingsSection>
	);
}

export function UsernameCard({ user }: { user: UserDTO }) {
	const [username, setUsername] = useState(user.username);
	const [isPending, startTransition] = useTransition();
	const router = useRouter();
	const onSaveUsernameChange = () =>
		startTransition(async () => {
			const result = await changeUsername(username);
			if (!result.success) {
				toast.error("That username is taken. Choose another one.");
			} else {
				// Username is server-rendered + prop-drilled (nav, account page);
				// refresh so those reflect the change (replaces revalidatePath('/')).
				router.refresh();
				toast.success(`Your username has successfully been changed to ${username}`);
			}
		});

	return (
		<SettingsSection title="Profile" index={0}>
			<SettingsRow label="Username" description="What you sign in with." htmlFor="username">
				<Input
					id="username"
					disabled={isPending}
					className="w-full sm:w-52"
					value={username}
					onChange={(e) => setUsername(e.target.value)}
					autoComplete="username"
				/>
				<Button
					onClick={onSaveUsernameChange}
					loading={isPending}
					disabled={username.trim() === "" || username === user.username}
					variant={username !== user.username ? "default" : "outline"}
				>
					Save
				</Button>
			</SettingsRow>
		</SettingsSection>
	);
}

export function PasswordCard() {
	const [current, setCurrent] = useState("");
	const [next, setNext] = useState("");
	const [confirm, setConfirm] = useState("");
	const [isPending, startTransition] = useTransition();

	const onSave = () =>
		startTransition(async () => {
			if (next.length < 8) {
				toast.error("New password must be at least 8 characters.");
				return;
			}
			if (next !== confirm) {
				toast.error("New passwords do not match.");
				return;
			}
			try {
				await changePassword({ currentPassword: current, newPassword: next });
				toast.success("Your password has been changed.");
				setCurrent("");
				setNext("");
				setConfirm("");
			} catch (e) {
				toast.error(e instanceof ApiError ? e.message : "Could not change password");
			}
		});

	return (
		<SettingsSection title="Password" description="At least 8 characters." index={2}>
			<SettingsRow label="Current password" htmlFor="current-password">
				<Input
					className="w-full sm:w-64"
					id="current-password"
					type="password"
					value={current}
					onChange={(e) => setCurrent(e.target.value)}
					disabled={isPending}
					autoComplete="current-password"
				/>
			</SettingsRow>
			<SettingsRow label="New password" htmlFor="new-password">
				<Input
					className="w-full sm:w-64"
					id="new-password"
					type="password"
					value={next}
					onChange={(e) => setNext(e.target.value)}
					disabled={isPending}
					autoComplete="new-password"
				/>
			</SettingsRow>
			<SettingsRow label="Confirm new password" htmlFor="confirm-password">
				<Input
					className="w-full sm:w-64"
					id="confirm-password"
					type="password"
					value={confirm}
					onChange={(e) => setConfirm(e.target.value)}
					disabled={isPending}
					autoComplete="new-password"
				/>
			</SettingsRow>
			<div className="flex justify-end border-t border-black/[0.06] bg-black/[0.02] px-4 py-3">
				<Button onClick={onSave} loading={isPending} disabled={!current || !next}>
					Change password
				</Button>
			</div>
		</SettingsSection>
	);
}

export function DeleteAccountCard() {
	return (
		<SettingsSection title="Danger zone" tone="danger" index={4}>
			<SettingsRow label="Delete account" description="Everything you own and every trip goes with it.">
				<DeleteAccountDialog />
			</SettingsRow>
		</SettingsSection>
	);
}

function DeleteAccountDialog() {
	const [open, setOpen] = useState(false);
	const router = useRouter();

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button variant="destructive" />}>Delete account</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Delete your account?</DialogTitle>
					<DialogDescription>Your clothing, bathroom, electronics, documents and trips are deleted for good. This can’t be undone.</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button
						onClick={(e) => {
							e.preventDefault();
							setOpen(false);
						}}
						variant="secondary"
					>
						Cancel
					</Button>
					<Button
						type="submit"
						variant="destructive"
						onClick={async () => {
							await deleteUser();
							router.push("/sign-in");
						}}
					>
						Delete
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
