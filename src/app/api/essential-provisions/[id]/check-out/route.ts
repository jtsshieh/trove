import { z } from "zod";

import * as service from "@/app/(app)/trips/[tripId]/containers/_packing/_data/service";
import { authedRoute } from "@/lib/api/http";

const paramsSchema = z.object({ id: z.string() });

// Check out one in-stock unit of a bathroom essential for this trip.
export const POST = authedRoute({
	params: paramsSchema,
	handler: ({ user, params }) => service.checkOutEssentialProvisionUnit(user.id, params.id),
});
