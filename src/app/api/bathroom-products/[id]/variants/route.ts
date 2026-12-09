import { z } from "zod";

import { createVariantSchema } from "@/lib/domains/supplies/schemas";
import * as service from "@/app/(app)/bathroom/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const POST = authedRoute({
	params: paramsSchema,
	body: createVariantSchema,
	handler: ({ user, params, body }) => service.addBathroomVariant(user.id, params.id, body),
});
