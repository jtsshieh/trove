import { z } from "zod";

import { changeGearOrderSchema } from "@/app/(app)/gear/_data/schemas";
import * as service from "@/app/(app)/gear/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const PATCH = authedRoute({
	params: paramsSchema,
	body: changeGearOrderSchema,
	handler: ({ user, params, body }) => service.reorderGear(user.id, params.id, body.order),
});
