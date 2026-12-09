import { z } from "zod";

import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const POST = authedRoute({
	params: paramsSchema,
	handler: ({ user, params }) => service.checkInUnit(user.id, params.id),
});
