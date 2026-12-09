import { queryOptions } from "@tanstack/react-query";

import { fetchOrderableItems, fetchOrderGaps, fetchOrders } from "./api";

export const ordersKeys = {
	orders: ["orders"] as const,
	gaps: ["orders", "gaps"] as const,
	items: ["orders", "items"] as const,
};

export const ordersQueryOptions = queryOptions({
	queryKey: ordersKeys.orders,
	queryFn: fetchOrders,
});

export const orderGapsQueryOptions = queryOptions({
	queryKey: ordersKeys.gaps,
	queryFn: fetchOrderGaps,
});

export const orderableItemsQueryOptions = queryOptions({
	queryKey: ordersKeys.items,
	queryFn: fetchOrderableItems,
});
