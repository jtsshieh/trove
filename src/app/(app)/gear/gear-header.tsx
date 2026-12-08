"use client";

import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { TileStyleToggle } from "@/components/tile-style";

import { CreateGearDialog } from "./gear-dialogs";
import { GearListContent } from "./page-wrapper";

/** Add item in the header, then the list. */
export function GearHeader() {
	return (
		<>
			<PageTitle>Gear</PageTitle>
			<HeaderActions>
				<TileStyleToggle />
				<CreateGearDialog />
			</HeaderActions>
			<GearListContent />
		</>
	);
}
