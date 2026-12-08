import { z } from "zod";

import * as service from "@/app/(app)/trips/[tripId]/containers/_packing/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

// Return a bathroom essential's checked-out unit to stock.
export const POST = authedRoute({
	params: paramsSchema,
	handler: ({ user, params }) => service.checkInEssentialProvisionUnit(user.id, params.id),
});
