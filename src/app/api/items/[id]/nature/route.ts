import { z } from "zod";

import { ItemNature } from "@/generated/prisma/enums";
import * as service from "@/lib/domains/supplies/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

/** How an item outside Bathroom is tracked: kept, used up, or laundered. */
export const PUT = authedRoute({
	params: paramsSchema,
	body: z.object({ nature: z.enum([ItemNature.Durable, ItemNature.Consumable, ItemNature.Launderable]) }),
	handler: ({ user, params, body }) => service.setNature(user.id, params.id, body.nature),
});
