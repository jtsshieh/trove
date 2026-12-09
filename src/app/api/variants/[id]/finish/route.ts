import { z } from "zod";

import { finishUnitSchema } from "@/lib/domains/supplies/schemas";
import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const POST = authedRoute({
	params: paramsSchema,
	body: finishUnitSchema,
	handler: ({ user, params, body }) => service.finishUnit(user.id, params.id, body),
});
