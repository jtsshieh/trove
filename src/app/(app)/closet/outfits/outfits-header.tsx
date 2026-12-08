"use client";

import { Plus } from "lucide-react";

import { HeaderActions } from "@/components/app-shell/header-slots";
import { Button } from "@/components/ui/button";

import { useRequestOutfitCreate } from "./outfit-actions-context";

/** New outfit, in the header. It drives the builder's create flow through context, so it paints before the grid streams. */
export function OutfitsHeader() {
	const requestCreate = useRequestOutfitCreate();

	return (
		<HeaderActions>
			<Button onClick={requestCreate} aria-label="New outfit" className="max-sm:w-8 max-sm:px-0">
				<Plus />
				<span className="max-sm:sr-only">New outfit</span>
			</Button>
		</HeaderActions>
	);
}
