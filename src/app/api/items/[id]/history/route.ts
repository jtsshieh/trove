import { z } from "zod";

import { authedRoute } from "@/lib/api/http";
import { getItemHistory } from "@/lib/domains/places/history";

/** One item's log, newest first: its moves, and a supply's purchases and units started and used up. */
export const GET = authedRoute({
	params: z.object({ id: z.string() }),
	handler: ({ user, params }) => getItemHistory(user.id, params.id),
});
