import { z } from "zod";

import { getTripOut, unpackSchema, unpackTrip } from "@/app/(app)/trips/[tripId]/_data/unpack";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ tripId: z.string() });

/** Everything still out with the trip, for the unpack sheet. */
export const GET = authedRoute({
	params: paramsSchema,
	handler: ({ user, params }) => getTripOut(user.id, params.tripId),
});

/** Check everything back in, but for the exceptions. */
export const POST = authedRoute({
	params: paramsSchema,
	body: unpackSchema,
	handler: ({ user, params, body }) => unpackTrip(user.id, params.tripId, body),
});
