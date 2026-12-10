import { z } from "zod";

import { setDecantSchema } from "@/app/(app)/trips/[tripId]/essentials/_data/schemas";
import * as service from "@/app/(app)/trips/[tripId]/essentials/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

// Decant an essential into one of the user's travel bottles for its trip, or take it out of one.
export const PUT = authedRoute({
	params: paramsSchema,
	body: setDecantSchema,
	handler: ({ user, params, body }) => service.setDecant(user.id, params.id, body),
});
