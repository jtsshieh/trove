import { z } from "zod";

import { openBathroomUnitSchema } from "@/app/(app)/bathroom/_data/schemas";
import * as service from "@/app/(app)/bathroom/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const POST = authedRoute({
	params: paramsSchema,
	body: openBathroomUnitSchema,
	handler: ({ user, params, body }) => service.openBathroomUnit(user.id, params.id, body),
});
