import { z } from "zod";

import { moveUnitsSchema } from "@/lib/domains/supplies/schemas";
import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const POST = authedRoute({
	params: paramsSchema,
	body: moveUnitsSchema,
	handler: ({ user, params, body }) => service.moveUnits(user.id, params.id, body),
});
