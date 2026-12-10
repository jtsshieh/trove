"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";

import { setDecant } from "./_data/api";
import { essentialsBoardKeys } from "./_data/queries";

/**
 * The compliance panel's one-tap fix: decant a carry-on liquid that's over the
 * limit into a free travel bottle (filled to the brim), then re-judge the bags.
 */
export function DecantFixButton({
	tripId,
	provisionId,
	bottleId,
	bottleName,
	capacityMl,
}: {
	tripId: string;
	provisionId: string;
	bottleId: string;
	bottleName: string;
	capacityMl: number;
}) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const decant = useMutation({
		mutationFn: () => setDecant(provisionId, { containerId: bottleId, fillMl: capacityMl }),
		onSuccess: () => {
			toast.success(`Decanted into ${bottleName}`);
			void queryClient.invalidateQueries({ queryKey: essentialsBoardKeys.board(tripId) });
			router.refresh();
		},
		onError: (error) => toast.error(error instanceof ApiError ? error.message : "Something went wrong"),
	});

	return (
		<Button
			type="button"
			size="xs"
			variant="outline"
			loading={decant.isPending}
			onClick={() => decant.mutate()}
			data-testid="decant-fix"
			className="mt-1 ml-3 border-current/30 bg-transparent"
		>
			Decant into {bottleName}
		</Button>
	);
}
