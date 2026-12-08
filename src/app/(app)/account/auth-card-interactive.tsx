"use client";

import { WebAuthnError, browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import { format, formatRelative } from "date-fns";
import { AlertCircle, KeyRound, Pencil, Trash } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import React, { FormEvent, useEffect, useState, useTransition } from "react";

import aaguids from "@/app/(auth)/_data/aaguids.json";
import { renamePasskeySchema } from "@/app/(auth)/_data/schemas";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormMessage, useAppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

import { deletePasskey, getRegistrationOptions, renamePasskey, verifyRegistration } from "./_data/api";
import type { PasskeyDTO } from "./_data/fetchers";
import { SettingsSection } from "./_components/settings";

export function AuthCardInteractive({ passkeys }: { passkeys: PasskeyDTO[] }) {
	const [isPending, startTransition] = useTransition();
	const [error, setError] = useState("");
	const router = useRouter();
	const createPasskey = () =>
		startTransition(async () => {
			const registrationOptions = await getRegistrationOptions();
			let attestationResponse;
			try {
				attestationResponse = await startRegistration(registrationOptions);
			} catch (error) {
				if (error instanceof WebAuthnError) {
					if (error.code == "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") {
						setError("This device has already had a passkey registered to it.");
					} else if (error.code == "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY") {
						setError("The passkey prompt either timed out or was canceled.");
					} else {
						console.log(error);
						setError("An unknown error occurred.");
					}
				} else {
					console.log(error);
					setError("An unknown error occurred.");
				}
				setTimeout(() => setError(""), 10000);

				return;
			}

			const verificationResponse = await verifyRegistration(attestationResponse, registrationOptions.user.id);

			if (verificationResponse.type === "failure") {
				if (verificationResponse.code === "INVALID_PASSKEY") {
					setError("Your passkey couldn't be verified.");
				} else if (verificationResponse.code === "TIME_OUT") {
					setError("This session has timed out. Please try again.");
				} else {
					setError("An unknown error occurred.");
				}
				setTimeout(() => setError(""), 10000);
			} else {
				// The passkey list is server-rendered + prop-drilled; refresh so the
				// new passkey appears (replaces revalidatePath('/dashboard/account')).
				router.refresh();
				toast.success("Passkey added successfully");
				setError("");
			}
		});

	return (
		<SettingsSection title="Passkeys" description="Sign in with Face ID, Touch ID or a security key." index={3}>
			{error !== "" && (
				<div className="text-destructive bg-destructive/[0.06] text-label flex items-center gap-2 px-4 py-2.5">
					<AlertCircle className="size-4 shrink-0" />
					{error}
				</div>
			)}
			{passkeys.map((passkey) => (
				<PasskeyRow passkey={passkey} key={passkey.id} />
			))}
			<div className="flex items-center justify-between gap-3 px-4 py-3 not-first:border-t not-first:border-black/[0.06]">
				<p className="text-meta text-muted-foreground">{passkeys.length === 0 ? "No passkeys yet." : `${passkeys.length} saved`}</p>
				<Button
					variant="outline"
					onClick={createPasskey}
					loading={isPending}
					{...(typeof window !== "undefined" && !browserSupportsWebAuthn() && { disabled: true })}
				>
					{!isPending && <KeyRound />} Add passkey
				</Button>
			</div>
		</SettingsSection>
	);
}

function PasskeyRow({ passkey }: { passkey: PasskeyDTO }) {
	const [now] = useState(() => new Date());
	return (
		<div className="group/passkey flex items-center gap-3 px-4 py-3 not-first:border-t not-first:border-black/[0.06]">
			{"icon_light" in aaguids[passkey.aaguid as keyof typeof aaguids] ? (
				<Image
					width={32}
					height={32}
					className="size-8 shrink-0 rounded-[9px]"
					src={
						// @ts-ignore
						aaguids[passkey.aaguid as keyof typeof aaguids].icon_light
					}
					alt=""
				/>
			) : (
				<span aria-hidden className="app-glyph text-brand inline-flex size-8 shrink-0 items-center justify-center rounded-[9px]">
					<KeyRound className="size-4" />
				</span>
			)}
			<div className="min-w-0 flex-1">
				<p className="text-body truncate font-medium">{passkey.name}</p>
				<p className="text-meta text-muted-foreground truncate">
					Added {format(passkey.createdAt, "LLL d, y")} · {passkey.lastUsed ? `used ${formatRelative(passkey.lastUsed, now)}` : "never used"}
				</p>
			</div>
			<div className="flex shrink-0 items-center">
				<EditPasskeyDialog passkey={passkey} />
				<DeletePasskeyDialog passkey={passkey} />
			</div>
		</div>
	);
}

function EditPasskeyDialog({ passkey }: { passkey: PasskeyDTO }) {
	const [open, setOpen] = useState(false);
	const [isPending, startTransition] = useTransition();
	const router = useRouter();
	const form = useAppForm({
		schema: renamePasskeySchema,
		defaultValues: {
			name: passkey.name,
		},
	});

	const onSubmit = form.handleSubmit((data) =>
		startTransition(async () => {
			await renamePasskey(passkey.id, data.name);
			// The passkey list is server-rendered + prop-drilled; refresh so the
			// new name appears (replaces revalidatePath('/dashboard/account')).
			router.refresh();
			setOpen(false);
		}),
	);

	useEffect(() => {
		form.reset({
			name: passkey.name,
		});
	}, [passkey.name]);
	return (
		<Dialog
			open={open}
			onOpenChange={(newOpen) => {
				if (!newOpen) {
					form.reset({
						name: passkey.name,
					});
					setOpen(false);
				} else {
					setOpen(true);
				}
			}}
		>
			<DialogTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`Rename ${passkey.name}`} title="Rename" />}>
				<Pencil />
			</DialogTrigger>
			<DialogContent>
				<Form {...form}>
					<form onSubmit={onSubmit} className="space-y-5">
						<DialogHeader>
							<DialogTitle>Rename passkey</DialogTitle>
						</DialogHeader>
						<FormField
							control={form.control}
							name="name"
							render={({ field }) => (
								<FormItem className="flex flex-col">
									<FormLabel>Name</FormLabel>
									<Input disabled={isPending} placeholder="e.g. MacBook" {...field} />
									<FormMessage />
								</FormItem>
							)}
						/>
						<DialogFooter>
							<Button type="submit" loading={isPending}>
								Save
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}

function DeletePasskeyDialog({ passkey }: { passkey: PasskeyDTO }) {
	const [open, setOpen] = useState(false);
	const router = useRouter();

	const [isPending, startTransition] = useTransition();
	const onSubmit = (e: FormEvent<HTMLFormElement>) =>
		startTransition(async () => {
			e.preventDefault();
			await deletePasskey(passkey.id);
			// The passkey list is server-rendered + prop-drilled; refresh so the
			// deleted passkey disappears (replaces revalidatePath('/dashboard/account')).
			router.refresh();
			setOpen(false);
		});

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					<Button
						size="icon-sm"
						variant="ghost"
						className="hover:text-destructive hover:bg-destructive/10"
						aria-label={`Delete ${passkey.name}`}
						title="Delete"
					/>
				}
			>
				<Trash />
			</DialogTrigger>
			<DialogContent render={<form onSubmit={onSubmit} />}>
				<DialogHeader>
					<DialogTitle>Delete {passkey.name}?</DialogTitle>
					<DialogDescription>You won’t be able to sign in with it any more.</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button
						onClick={(e) => {
							e.preventDefault();
							setOpen(false);
						}}
						variant="secondary"
						disabled={isPending}
					>
						Cancel
					</Button>
					<Button type="submit" variant="destructive" loading={isPending}>
						Delete
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
