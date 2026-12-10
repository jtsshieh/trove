import { z } from "zod";

import { authedRoute } from "@/lib/api/http";
import { joinSetSchema } from "@/lib/domains/links/schemas";
import { joinSet, leaveSet } from "@/lib/domains/links/service";

const params = z.object({ id: z.string() });

/** Put the item in another's set ("goes with"). */
export const POST = authedRoute({
	params,
	body: joinSetSchema,
	handler: ({ user, params, body }) => joinSet(user.id, params.id, body.withItemId),
});

/** Take the item out of its set. */
export const DELETE = authedRoute({
	params,
	handler: ({ user, params }) => leaveSet(user.id, params.id),
});
