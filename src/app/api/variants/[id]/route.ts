import { z } from "zod";

import { editVariantSchema } from "@/lib/domains/supplies/schemas";
import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const PATCH = authedRoute({
	params: paramsSchema,
	body: editVariantSchema,
	handler: ({ user, params, body }) => service.editVariant(user.id, params.id, body),
});

export const DELETE = authedRoute({
	params: paramsSchema,
	handler: ({ user, params }) => service.deleteVariant(user.id, params.id),
});
