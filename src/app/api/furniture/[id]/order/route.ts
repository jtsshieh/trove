import { z } from "zod";

import { changeFurnitureOrderSchema } from "@/app/(app)/home/_data/schemas";
import * as service from "@/app/(app)/home/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const PATCH = authedRoute({
	params: paramsSchema,
	body: changeFurnitureOrderSchema,
	handler: ({ user, params, body }) => service.reorderFurniture(user.id, params.id, body.order),
});
