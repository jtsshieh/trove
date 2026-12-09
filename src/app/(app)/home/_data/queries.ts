import { queryOptions } from "@tanstack/react-query";

import { fetchFurniture } from "./api";

export const furnitureKeys = {
	furniture: ["furniture"] as const,
};

export const furnitureQueryOptions = queryOptions({
	queryKey: furnitureKeys.furniture,
	queryFn: fetchFurniture,
});
