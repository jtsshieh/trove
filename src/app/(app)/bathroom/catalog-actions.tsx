"use client";

import { useQuery } from "@tanstack/react-query";

import { TileStyleToggle } from "@/components/tile-style";

import { bathroomTypesQueryOptions } from "./_data/queries";
import { CreateBathroomProductDialog } from "./bathroom-product-dialogs";
import { BathroomTypeManagerDialog } from "./bathroom-type-manager";
import { BulkAddBathroomDialog } from "./bulk-add-bathroom-dialog";
import { CATEGORY_META, compareTypes, type BathroomTab } from "./categories";

/**
 * The Catalog header controls: the Cards/Rows style, manage types, bulk add, and
 * add a single product. On a category's tab a new product starts as that
 * category's first type.
 */
export function CatalogActions({ tab }: { tab: BathroomTab }) {
	const { data: types } = useQuery(bathroomTypesQueryOptions);
	const defaultType = tab
		? types
				?.filter((t) => t.category === tab)
				.map((t) => t.name)
				.sort(compareTypes(tab))[0]
		: undefined;
	return (
		<>
			<TileStyleToggle />
			<BathroomTypeManagerDialog tab={tab} />
			<BulkAddBathroomDialog />
			{/* Keyed so the form picks up the default once the types load. */}
			<CreateBathroomProductDialog key={defaultType} defaultType={defaultType} />
		</>
	);
}
