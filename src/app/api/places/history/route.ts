import { z } from "zod";

import { authedRoute } from "@/lib/api/http";
import { getHistory } from "@/lib/domains/places/history";

/** The log across everything, newest first: moves, check-outs, stock bought and used up. */
export const GET = authedRoute({
	query: z.object({ limit: z.coerce.number().int().min(1).max(1000).default(100) }),
	handler: ({ user, query }) => getHistory(user.id, query.limit),
});
