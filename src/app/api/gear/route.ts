import { getAllGear } from "@/app/(app)/gear/_data/fetchers";
import { createGearSchema } from "@/app/(app)/gear/_data/schemas";
import * as service from "@/app/(app)/gear/_data/service";
import { authedRoute } from "@/lib/api/http";

export const GET = authedRoute({
	handler: () => getAllGear(),
});

export const POST = authedRoute({
	body: createGearSchema,
	handler: ({ user, body }) => service.createGear(user.id, body),
});
