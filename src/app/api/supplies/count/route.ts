import { authedRoute } from "@/lib/api/http";
import { countStock } from "@/lib/domains/supplies/count";
import { countStockSchema } from "@/lib/domains/supplies/schemas";

/** Save a stock count at a location: what's on hand comes to the counted numbers. */
export const POST = authedRoute({
	body: countStockSchema,
	handler: ({ user, body }) => countStock(user.id, body),
});
