"use client";

import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { TileStyleToggle } from "@/components/tile-style";

import { CreateGearDialog } from "./gear-dialogs";
import { gearTab, type GearTabSlug } from "./kinds";
import { GearListContent } from "./page-wrapper";

/** Add item in the header (as one of the tab's kinds), then the tab's list. */
export function GearHeader({ tab = "" }: { tab?: GearTabSlug }) {
	const { name, kinds } = gearTab(tab);
	return (
		<>
			<PageTitle>{tab ? name : "Gear"}</PageTitle>
			<HeaderActions>
				<TileStyleToggle />
				<CreateGearDialog defaultKind={kinds[0]} />
			</HeaderActions>
			<GearListContent tab={tab} />
		</>
	);
}
