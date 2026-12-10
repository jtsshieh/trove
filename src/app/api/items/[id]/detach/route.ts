import { z } from "zod";

import { authedRoute } from "@/lib/api/http";
import { detachSchema } from "@/lib/domains/links/schemas";
import { detach } from "@/lib/domains/links/service";

/** Detach an item from its host, to a place of its own. */
export const POST = authedRoute({
	params: z.object({ id: z.string() }),
	body: detachSchema,
	handler: ({ user, params, body }) => detach(user.id, params.id, body.toPlaceId),
});
