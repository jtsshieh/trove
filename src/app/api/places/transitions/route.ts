import { authedRoute } from "@/lib/api/http";
import { transitionSchema } from "@/lib/domains/places/holding-schemas";
import { transition } from "@/lib/domains/places/holdings";

/** Move, check out, check in, or take units off the books, and log it. */
export const POST = authedRoute({
	body: transitionSchema,
	handler: ({ user, body }) => transition(user.id, body),
});
