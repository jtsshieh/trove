"use client";

import type { TripMode } from "@/generated/prisma/enums";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { changeTripMode } from "../_data/api";

/** The dashboard's next step when it's "move the trip on": Provision → Pack → Audit. */
export function AdvanceModeButton({ tripId, to, children }: { tripId: string; to: TripMode; children: React.ReactNode }) {
	const router = useRouter();
	const [pending, startTransition] = useTransition();

	return (
		<Button
			variant="brand"
			loading={pending}
			onClick={() =>
				startTransition(async () => {
					try {
						await changeTripMode(tripId, to);
						router.refresh();
					} catch {
						toast.error("Could not change trip mode");
					}
				})
			}
		>
			{children}
			<ArrowRight data-icon="inline-end" />
		</Button>
	);
}
