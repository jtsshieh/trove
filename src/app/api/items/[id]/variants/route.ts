import { z } from "zod";

import { createVariantSchema } from "@/lib/domains/supplies/schemas";
import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

/** Add a size to a supply outside Bathroom (a 2-pack, a single). */
export const POST = authedRoute({
	params: paramsSchema,
	body: createVariantSchema,
	handler: ({ user, params, body }) => service.addVariant(user.id, params.id, body),
});
