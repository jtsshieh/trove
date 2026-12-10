import { queryOptions } from "@tanstack/react-query";

import { fetchBathroomProducts, fetchBathroomTypes, fetchBathroomUnits, fetchSupplies } from "./api";

export const bathroomKeys = {
	products: ["bathroom-products"] as const,
	units: ["bathroom-units"] as const,
	types: ["bathroom-types"] as const,
	/** Under products, so whatever refreshes the products refreshes these too. */
	supplies: ["bathroom-products", "all-apps"] as const,
};

export const bathroomProductsQueryOptions = queryOptions({
	queryKey: bathroomKeys.products,
	queryFn: fetchBathroomProducts,
});

export const bathroomUnitsQueryOptions = queryOptions({
	queryKey: bathroomKeys.units,
	queryFn: fetchBathroomUnits,
});

export const bathroomTypesQueryOptions = queryOptions({
	queryKey: bathroomKeys.types,
	queryFn: fetchBathroomTypes,
});

/** Every supply, from any app (a duvet cover in Home beside Bathroom's towels). */
export const suppliesQueryOptions = queryOptions({
	queryKey: bathroomKeys.supplies,
	queryFn: fetchSupplies,
});
