import { notFound } from "next/navigation";

// Unknown URLs under this section render its not-found.tsx inside the section's
// shell, instead of falling through to the bare root 404.
export default function Missing() {
	notFound();
}
