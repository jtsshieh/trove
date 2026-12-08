"use client";

import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { BulkAddElectronicsDialog } from "./bulk-add-electronics-dialog";
import { CreateElectronicDialog } from "./electronic-dialogs";
import { ElectronicsListContent } from "./page-wrapper";

/**
 * The title block + the Bulk add and Add buttons (the Add button needs the brand
 * picker, so it streams behind a Suspense skeleton), then the list content.
 */
export function ElectronicsHeader() {
	return (
		<>
			<PageTitle>Electronics</PageTitle>
			<HeaderActions>
				<BulkAddElectronicsDialog />
				<Suspense fallback={<Skeleton className="size-9 sm:h-10 sm:w-40" />}>
					<CreateElectronicDialog />
				</Suspense>
			</HeaderActions>
			<ElectronicsListContent />
		</>
	);
}
