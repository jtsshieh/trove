import { queryOptions } from "@tanstack/react-query";

import { fetchGear } from "./api";

export const gearKeys = {
	gear: ["gear"] as const,
};

export const gearQueryOptions = queryOptions({
	queryKey: gearKeys.gear,
	queryFn: fetchGear,
});
