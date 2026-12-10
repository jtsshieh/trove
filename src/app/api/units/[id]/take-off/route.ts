import { z } from "zod";

import { authedRoute } from "@/lib/api/http";
import { takeOff } from "@/lib/domains/links/service";

/** Take a unit off its host: it's used up. */
export const POST = authedRoute({
	params: z.object({ id: z.string() }),
	handler: ({ user, params }) => takeOff(user.id, params.id),
});
