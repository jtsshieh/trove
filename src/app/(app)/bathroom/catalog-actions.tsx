"use client";

import { TileStyleToggle } from "@/components/tile-style";

import { CreateBathroomProductDialog } from "./bathroom-product-dialogs";
import { BathroomTypeManagerDialog } from "./bathroom-type-manager";
import { BulkAddBathroomDialog } from "./bulk-add-bathroom-dialog";

/** The Catalog header controls: the Cards/Rows style, manage types, bulk add, and add a single product. */
export function CatalogActions() {
	return (
		<>
			<TileStyleToggle />
			<BathroomTypeManagerDialog />
			<BulkAddBathroomDialog />
			<CreateBathroomProductDialog />
		</>
	);
}
