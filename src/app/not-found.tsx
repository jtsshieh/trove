import type { Metadata } from "next";
import Link from "next/link";
import { PackageSearch } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Not found · Trove" };

// Shown for unknown URLs and wherever a page calls notFound() (a deleted item,
// a trip that isn't yours). Next ships this with every page, so it stays a
// Server Component with a plain <Link>.
export default function NotFound() {
	return (
		<main className="app-canvas flex min-h-svh items-center justify-center px-4">
			<div className="card-surface animate-rise flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl px-8 py-10 text-center">
				<div className="raised flex size-14 items-center justify-center rounded-2xl text-muted-foreground">
					<PackageSearch className="size-7" strokeWidth={1.6} />
				</div>
				<div className="flex flex-col gap-1.5">
					<p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">404</p>
					<h1 className="text-title">Nothing here</h1>
					<p className="text-body text-muted-foreground">This page doesn&rsquo;t exist, or what it showed has been deleted.</p>
				</div>
				<Link href="/" className={buttonVariants({ className: "w-full" })}>
					Back to Trove
				</Link>
			</div>
		</main>
	);
}
