import { z } from "zod";

import { editLineSchema, orderAppSchema } from "@/app/(app)/orders/_data/schemas";
import * as service from "@/app/(app)/orders/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ app: orderAppSchema, id: z.string() });

export const PATCH = authedRoute({
	params: paramsSchema,
	body: editLineSchema,
	handler: ({ user, params, body }) => service.editOrderLine(user.id, params, body),
});

export const DELETE = authedRoute({
	params: paramsSchema,
	handler: ({ user, params }) => service.removeOrderLine(user.id, params),
});
