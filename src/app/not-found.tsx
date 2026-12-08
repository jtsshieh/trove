import type { Metadata } from "next";
import { PackageSearch } from "lucide-react";

import { NotFoundPanel } from "@/components/not-found-panel";

export const metadata: Metadata = { title: "Not found · Trove" };

// URLs outside every app (and anything signed-out visitors hit). Inside an app,
// the section's own not-found.tsx keeps its shell. Next ships this with every
// page, so it stays a Server Component with a plain <Link>.
export default function NotFound() {
	return (
		<main className="app-canvas flex min-h-svh items-center justify-center px-4">
			<NotFoundPanel icon={PackageSearch} title="Nothing here" href="/" linkLabel="Back to Trove" />
		</main>
	);
}
