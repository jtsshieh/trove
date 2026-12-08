"use client";

import { ArrowRight } from "lucide-react";
import React, { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api/errors";
import { accentStyle, LAUNCHER_APPS } from "@/lib/apps";

import { AuthError, AuthFrame, useFinishSignIn } from "@/app/(auth)/_components/auth-frame";

import { submitSetup } from "./_data/api";

// The non-admin apps to highlight on the welcome screen.
const HIGHLIGHTS = LAUNCHER_APPS.filter((a) => !a.adminOnly);

export function SetupWizard() {
	const { done, finish } = useFinishSignIn();
	const [step, setStep] = useState<"welcome" | "account">("welcome");

	const [username, setUsername] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState("");
	const [pending, startTransition] = useTransition();

	const createAdmin = () =>
		startTransition(async () => {
			setError("");
			if (password.length < 8) {
				setError("Password must be at least 8 characters.");
				return;
			}
			try {
				await submitSetup(username.trim(), password);
				finish();
			} catch (e) {
				setError(e instanceof ApiError ? e.message : "Setup failed.");
			}
		});

	return step === "welcome" ? (
		<AuthFrame title="Welcome to Trove" description="Everything you own, and everywhere you take it." step="welcome" wide>
			<ul className="flex flex-col gap-1.5">
				{HIGHLIGHTS.map((app, i) => (
					<li
						key={app.id}
						className="animate-rise flex items-center gap-3 rounded-[14px] bg-white/70 p-2.5 shadow-[0_0_0_0.5px_rgb(0_0_0/0.07)]"
						style={{ ...accentStyle(app.accent), animationDelay: `${120 + i * 45}ms` }}
					>
						<span className="app-glyph text-brand inline-flex size-10 shrink-0 items-center justify-center rounded-[12px]">
							<app.icon className="size-5" strokeWidth={1.9} />
						</span>
						<div className="min-w-0">
							<p className="text-heading">{app.name}</p>
							<p className="text-meta text-muted-foreground">{app.description}</p>
						</div>
					</li>
				))}
			</ul>
			<Button className="w-full" size="lg" onClick={() => setStep("account")}>
				Create the admin account
				<ArrowRight />
			</Button>
		</AuthFrame>
	) : (
		<AuthFrame title="Create the admin account" description="You can add more people later in Admin." step="account" gathered shake={error ? 1 : 0} done={done}>
			<form
				className="flex flex-col gap-4"
				onSubmit={(e) => {
					e.preventDefault();
					if (username.trim() && password) createAdmin();
				}}
			>
				{error && <AuthError>{error}</AuthError>}
				<div className="flex flex-col gap-2">
					<Label htmlFor="username">Username</Label>
					<Input id="username" className="h-10" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
				</div>
				<div className="flex flex-col gap-2">
					<Label htmlFor="password">Password</Label>
					<Input
						id="password"
						type="password"
						className="h-10"
						placeholder="At least 8 characters"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						autoComplete="new-password"
					/>
				</div>
				<div className="flex items-center justify-between gap-3 pt-1">
					<Button type="button" variant="ghost" onClick={() => setStep("welcome")} disabled={pending}>
						Back
					</Button>
					<Button type="submit" size="lg" loading={pending} disabled={!username.trim() || !password}>
						Create account
					</Button>
				</div>
			</form>
		</AuthFrame>
	);
}
