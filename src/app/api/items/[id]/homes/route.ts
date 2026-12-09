import { z } from "zod";

import { setHomesSchema } from "@/lib/domains/supplies/schemas";
import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const PUT = authedRoute({
	params: paramsSchema,
	body: setHomesSchema,
	handler: ({ user, params, body }) => service.setHomes(user.id, params.id, body),
});
