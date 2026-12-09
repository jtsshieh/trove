import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

/** Inventory keeps the state of things; adding one to the catalog happens in its app. */
export function AddInBathroom() {
	return (
		<Link href="/bathroom" className={buttonVariants({ variant: "outline" })}>
			Add in Bathroom <ArrowUpRight />
		</Link>
	);
}
