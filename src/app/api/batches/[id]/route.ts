import { z } from "zod";

import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const DELETE = authedRoute({
	params: paramsSchema,
	handler: ({ user, params }) => service.deleteBatch(user.id, params.id),
});
