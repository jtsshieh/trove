"use client";

import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { TileStyleToggle } from "@/components/tile-style";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { BulkAddElectronicsDialog } from "./bulk-add-electronics-dialog";
import { CreateElectronicDialog } from "./electronic-dialogs";
import { ElectronicsListContent } from "./page-wrapper";

/** Bulk add and Add item in the header (Add needs the brand list, so it streams), then the list. */
export function ElectronicsHeader() {
	return (
		<>
			<PageTitle>Electronics</PageTitle>
			<HeaderActions>
				<TileStyleToggle />
				<BulkAddElectronicsDialog />
				<Suspense fallback={<Skeleton className="h-8 w-24 rounded-(--control-radius)" />}>
					<CreateElectronicDialog />
				</Suspense>
			</HeaderActions>
			<ElectronicsListContent />
		</>
	);
}
