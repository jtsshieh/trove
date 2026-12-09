import { authedRoute } from "@/lib/api/http";
import { bulkTransitionSchema } from "@/lib/domains/places/holding-schemas";
import { bulkTransition } from "@/lib/domains/places/holdings";

/** Apply many changes from the board's selection in one transaction, each logged. */
export const POST = authedRoute({
	body: bulkTransitionSchema,
	handler: ({ user, body }) => bulkTransition(user.id, body.changes),
});
