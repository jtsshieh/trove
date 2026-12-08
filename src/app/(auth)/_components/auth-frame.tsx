import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The frame for screens outside the app shell (sign-in, first-run setup): the
 * home page's soft backdrop, the Trove mark, and a frosted card. `step` keys the
 * card's content so each step rises in.
 */
export function AuthFrame({
	title,
	description,
	children,
	step,
	wide,
}: {
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
	step?: string;
	wide?: boolean;
}) {
	return (
		<div className="home-backdrop flex min-h-svh w-full flex-col items-center justify-center px-4 py-10">
			<div className={cn("flex w-full flex-col items-center gap-6", wide ? "max-w-lg" : "max-w-sm")}>
				<div className="animate-rise flex items-center gap-2">
					<span aria-hidden className="trove-mark" />
					<span className="text-heading">Trove</span>
				</div>
				<div className="glass-strong w-full rounded-[22px] p-6 sm:p-7">
					<div key={step} className="animate-rise flex flex-col gap-5">
						<div className="flex flex-col gap-1">
							<h1 className="text-title">{title}</h1>
							{description && <p className="text-body text-muted-foreground">{description}</p>}
						</div>
						{children}
					</div>
				</div>
			</div>
		</div>
	);
}

/** An inline error line for a sign-in step. */
export function AuthError({ children }: { children: ReactNode }) {
	return (
		<div role="alert" className="text-destructive bg-destructive/[0.07] text-label animate-rise flex items-start gap-2 rounded-[10px] px-3 py-2.5">
			<AlertCircle className="mt-px size-4 shrink-0" />
			<span>{children}</span>
		</div>
	);
}

/** "Signing in as …": the username carried from step one. */
export function AuthUser({ username }: { username: string }) {
	return (
		<div className="recessed flex items-center gap-2.5 rounded-full py-1 pr-3.5 pl-1 self-start">
			<span aria-hidden className="bg-foreground/80 text-background text-eyebrow inline-flex size-6 items-center justify-center rounded-full uppercase">
				{username.slice(0, 1)}
			</span>
			<span className="text-label">{username}</span>
		</div>
	);
}
