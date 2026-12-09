import { z } from "zod";

import { bulkMarkUnitsSchema } from "@/lib/domains/supplies/schemas";
import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const POST = authedRoute({
	params: paramsSchema,
	body: bulkMarkUnitsSchema,
	handler: ({ user, params, body }) => service.bulkMarkUnits(user.id, params.id, body.to, body.count),
});
