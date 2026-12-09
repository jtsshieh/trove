import { z } from "zod";

import { editFurnitureSchema } from "@/app/(app)/home/_data/schemas";
import * as service from "@/app/(app)/home/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const PATCH = authedRoute({
	params: paramsSchema,
	body: editFurnitureSchema,
	handler: ({ user, params, body }) => service.editFurniture(user.id, params.id, body),
});

export const DELETE = authedRoute({
	params: paramsSchema,
	handler: ({ user, params }) => service.deleteFurniture(user.id, params.id),
});
