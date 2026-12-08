"use client";

import { useSuspenseQuery } from "@tanstack/react-query";

import { HeaderActions, HeaderMeta } from "@/components/app-shell/header-slots";

import { AfterHydration } from "../../_components/after-hydration";
import { BulkAddDialog } from "../bulk-add-dialog";
import { CreateClothingDialog } from "../clothing-dialogs";
import { brandsQueryOptions, clothingTypesQueryOptions } from "../_data/queries";

/** The clothes page's header: a piece count, Bulk add, and the primary Add clothing. */
export function ClothesHeader() {
	const { data: brands } = useSuspenseQuery(brandsQueryOptions);
	const { data: types } = useSuspenseQuery(clothingTypesQueryOptions);
	const pieces = types.reduce((sum, t) => sum + t.clothes.length, 0);

	return (
		<AfterHydration>
			{pieces > 0 && (
				<HeaderMeta>
					{pieces} {pieces === 1 ? "piece" : "pieces"}
				</HeaderMeta>
			)}
			<HeaderActions>
				<BulkAddDialog brands={brands} types={types} />
				<CreateClothingDialog brands={brands} types={types} />
			</HeaderActions>
		</AfterHydration>
	);
}
