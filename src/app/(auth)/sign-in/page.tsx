"use client";

import { WebAuthnAbortService, WebAuthnError, browserSupportsWebAuthn, browserSupportsWebAuthnAutofill, startAuthentication } from "@simplewebauthn/browser";
import { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/types";
import React, { useEffect, useEffectEvent, useState, useTransition } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, useAppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { focusOnMount } from "@/lib/utils";
import { AuthError, AuthFrame, AuthUser, useFinishSignIn } from "../_components/auth-frame";
import { getAuthOptions, getPasskeyOptions, signInWithPassword, verifyAuthentication } from "../_data/api";

const formSchema = z.object({
	username: z.string(),
});

export default function SigninPage() {
	const form = useAppForm({
		schema: formSchema,
		defaultValues: { username: "" },
	});
	const { done, finish } = useFinishSignIn();
	const [isPending, startTransition] = useTransition();
	const [error, setError] = useState("");
	const [misses, setMisses] = useState(0);
	const [type, setType] = useState("");

	const onSubmit = form.handleSubmit((data) =>
		startTransition(async () => {
			const result = await getAuthOptions(data.username);

			if (result.type === "failure") {
				setError("There is no account with this username.");
				setMisses((n) => n + 1);
			}

			if (result.type === "password") setType("password");

			if (result.type === "passkey") {
				setType("passkey");
				await doPasskeyAuth(result.options);
			}
		}),
	);

	const doPasskeyAuth = async (options: PublicKeyCredentialRequestOptionsJSON, isAutofill: boolean = false) => {
		let authenticationResponse;

		try {
			authenticationResponse = await startAuthentication(options, isAutofill);
		} catch (error) {
			if (error instanceof WebAuthnError) {
				if (error.code === "ERROR_CEREMONY_ABORTED") return;
				if (error.code == "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY") {
					return setError("The passkey prompt either timed out or was canceled.");
				}
			}
			console.log(error);

			return setError("Your passkey couldn't be verified.");
		}

		const verificationResponse = await verifyAuthentication(authenticationResponse);
		if (verificationResponse.type === "success") {
			finish();
		} else {
			setMisses((n) => n + 1);
			if (verificationResponse.code === "INVALID_PASSKEY") {
				setError("Your passkey couldn't be verified.");
			} else if (verificationResponse.code === "TIME_OUT") {
				setError("This session has timed out.");
			} else {
				setError("An unknown error occurred.");
			}
		}
	};

	// Offer passkey autofill once, on mount.
	const offerPasskeyAutofill = useEffectEvent(async () => {
		if (browserSupportsWebAuthn() && (await browserSupportsWebAuthnAutofill())) {
			const options = await getPasskeyOptions();
			await doPasskeyAuth(options, true);
		}
	});
	useEffect(() => {
		void offerPasskeyAutofill();
	}, []);

	return (
		<>
			{type === "password" ? (
				<PasswordForm username={form.getValues().username} />
			) : type === "passkey" ? (
				<PasskeyForm
					username={form.getValues().username}
					error={error}
					shake={misses}
					done={done}
					doPasskeyAuth={doPasskeyAuth}
					changeToPassword={() => {
						// Cancel the passkey prompt: a ceremony left pending keeps this
						// sign-in's transition open, which holds back the move into the app.
						WebAuthnAbortService.cancelCeremony();
						setType("password");
					}}
				/>
			) : (
				<AuthFrame title="Sign in" description="Welcome back." step="username" shake={misses} done={done}>
					<Form {...form}>
						<form onSubmit={onSubmit} className="flex flex-col gap-4">
							{error !== "" && <AuthError>{error}</AuthError>}
							<FormField
								control={form.control}
								name="username"
								render={({ field }) => (
									<FormItem className="w-full">
										<FormLabel>Username</FormLabel>
										<FormControl>
											<Input disabled={isPending} autoComplete="username webauthn" className="h-10" {...field} />
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
							<Button className="w-full" size="lg" type="submit" loading={isPending}>
								Continue
							</Button>
						</form>
					</Form>
				</AuthFrame>
			)}
		</>
	);
}

function PasskeyForm({
	username,
	error,
	shake,
	done,
	doPasskeyAuth,
	changeToPassword,
}: {
	username: string;
	error: string;
	shake: number;
	done: boolean;
	doPasskeyAuth: (options: PublicKeyCredentialRequestOptionsJSON) => Promise<void>;
	changeToPassword: () => void;
}) {
	const [isPending, startTransition] = useTransition();

	const tryAgain = () =>
		startTransition(async () => {
			const options = await getPasskeyOptions();
			await doPasskeyAuth(options);
		});
	return (
		<AuthFrame title="Sign in" description={error ? undefined : "Waiting for your passkey…"} step="passkey" gathered shake={shake} done={done}>
			<AuthUser username={username} />
			{error !== "" && <AuthError>{error}</AuthError>}
			<div className="flex items-center justify-between gap-3">
				<Button variant="ghost" onClick={changeToPassword}>
					Use password instead
				</Button>
				{error !== "" && (
					<Button loading={isPending} onClick={tryAgain}>
						Try again
					</Button>
				)}
			</div>
		</AuthFrame>
	);
}

const passwordSchema = z.object({
	password: z.string(),
});

function PasswordForm({ username }: { username: string }) {
	const form = useAppForm({
		schema: passwordSchema,
		defaultValues: {
			password: "",
		},
	});
	const [isPending, startTransition] = useTransition();
	const [misses, setMisses] = useState(0);
	const { done, finish } = useFinishSignIn();

	const onSubmit = form.handleSubmit((data) =>
		startTransition(async () => {
			const result = await signInWithPassword(username, data.password);
			if (result.success) finish();
			else setMisses((n) => n + 1);
		}),
	);

	return (
		<AuthFrame title="Enter your password" step="password" gathered shake={misses} done={done}>
			<AuthUser username={username} />
			<Form {...form}>
				<form onSubmit={onSubmit} className="flex flex-col gap-4">
					{misses > 0 && <AuthError>That password isn’t right. Try again.</AuthError>}
					<FormField
						control={form.control}
						name="password"
						render={({ field }) => (
							<FormItem className="w-full">
								<FormLabel>Password</FormLabel>
								<FormControl>
									<Input disabled={isPending} type="password" autoComplete="current-password" className="h-10" {...field} ref={focusOnMount} />
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>
					<Button className="w-full" size="lg" type="submit" loading={isPending}>
						Continue
					</Button>
				</form>
			</Form>
		</AuthFrame>
	);
}
