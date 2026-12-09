import { z } from "zod";

import { useOneBathroomVariantSchema } from "@/app/(app)/bathroom/_data/schemas";
import * as service from "@/app/(app)/bathroom/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

export const POST = authedRoute({
	params: paramsSchema,
	body: useOneBathroomVariantSchema,
	handler: ({ user, params, body }) => service.useOneBathroomVariant(user.id, params.id, body),
});
