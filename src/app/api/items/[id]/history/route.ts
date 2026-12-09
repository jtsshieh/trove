import { z } from "zod";

import { authedRoute } from "@/lib/api/http";
import { getItemHistory } from "@/lib/domains/places/holdings";

/** Every move and state change of one item, newest first. */
export const GET = authedRoute({
	params: z.object({ id: z.string() }),
	handler: ({ user, params }) => getItemHistory(user.id, params.id),
});
