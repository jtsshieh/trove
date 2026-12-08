import { z } from "zod";

import { editGearSchema } from "@/app/(app)/gear/_data/schemas";
import * as service from "@/app/(app)/gear/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const PATCH = authedRoute({
	params: paramsSchema,
	body: editGearSchema,
	handler: ({ user, params, body }) => service.editGear(user.id, params.id, body),
});

export const DELETE = authedRoute({
	params: paramsSchema,
	handler: ({ user, params }) => service.deleteGear(user.id, params.id),
});
