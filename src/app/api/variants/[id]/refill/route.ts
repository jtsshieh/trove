import { z } from "zod";

import { refillUnitSchema } from "@/lib/domains/supplies/schemas";
import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const POST = authedRoute({
	params: paramsSchema,
	body: refillUnitSchema,
	handler: ({ user, params, body }) => service.refillUnit(user.id, params.id, body),
});
