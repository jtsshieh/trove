import { getAllSupplies } from "@/app/(app)/bathroom/_data/fetchers";
import { authedRoute } from "@/lib/api/http";

/** Every supply, from any app: what Inventory's Laundry, Stock and Board track by the unit. */
export const GET = authedRoute({
	handler: () => getAllSupplies(),
});
