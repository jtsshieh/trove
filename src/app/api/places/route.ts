import { authedRoute } from "@/lib/api/http";
import { createPlaceSchema } from "@/lib/domains/places/schemas";
import * as service from "@/lib/domains/places/service";

export const GET = authedRoute({
	handler: ({ user }) => service.listPlaces(user.id),
});

export const POST = authedRoute({
	body: createPlaceSchema,
	handler: ({ user, body }) => service.createPlace(user.id, body),
});
