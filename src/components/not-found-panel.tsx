import type { LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { getApp } from "@/lib/apps";

/** The 404 card: an icon, what's missing, and one way back. */
export function NotFoundPanel({
	icon: Icon,
	title,
	description = "This page doesn’t exist, or what it showed has been deleted.",
	href,
	linkLabel,
}: {
	icon: LucideIcon;
	title: string;
	description?: string;
	href: Route;
	linkLabel: string;
}) {
	return (
		<div className="card-surface animate-rise flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl px-8 py-10 text-center">
			<div className="raised flex size-14 items-center justify-center rounded-2xl text-muted-foreground">
				<Icon className="size-7" strokeWidth={1.6} />
			</div>
			<div className="flex flex-col gap-1.5">
				<p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">404</p>
				<h1 className="text-title">{title}</h1>
				<p className="text-body text-muted-foreground">{description}</p>
			</div>
			<Link href={href} className={buttonVariants({ className: "w-full" })}>
				{linkLabel}
			</Link>
		</div>
	);
}

/** Places the card in an app shell's content area, a little above center. */
export function InShellNotFound(props: Parameters<typeof NotFoundPanel>[0]) {
	return (
		<div className="flex w-full flex-1 items-start justify-center pt-[10vh]">
			<NotFoundPanel {...props} />
		</div>
	);
}

/** A section's 404, inside its shell, pointing back to the app's home. */
export function SectionNotFound({ appId }: { appId: string }) {
	const app = getApp(appId);
	if (!app) throw new Error(`Unknown app: ${appId}`);
	return <InShellNotFound icon={app.icon} title={`Not in ${app.name}`} href={app.href} linkLabel={`Back to ${app.name}`} />;
}
