import { getOrders } from "@/app/(app)/orders/_data/fetchers";
import { authedRoute } from "@/lib/api/http";

export const GET = authedRoute({
	handler: () => getOrders(),
});
