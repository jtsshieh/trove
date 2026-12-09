import { z } from "zod";

import { authedRoute } from "@/lib/api/http";
import { editPlaceSchema } from "@/lib/domains/places/schemas";
import * as service from "@/lib/domains/places/service";

const paramsSchema = z.object({ id: z.string() });

export const PATCH = authedRoute({
	params: paramsSchema,
	body: editPlaceSchema,
	handler: ({ user, params, body }) => service.editPlace(user.id, params.id, body),
});

export const DELETE = authedRoute({
	params: paramsSchema,
	// Where what was kept there goes; left out, it has no place.
	query: z.object({ moveTo: z.string().optional() }),
	handler: ({ user, params, query }) => service.deletePlace(user.id, params.id, query.moveTo),
});
