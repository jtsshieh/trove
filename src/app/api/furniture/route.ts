import { getAllFurniture } from "@/app/(app)/home/_data/fetchers";
import { createFurnitureSchema } from "@/app/(app)/home/_data/schemas";
import * as service from "@/app/(app)/home/_data/service";
import { authedRoute } from "@/lib/api/http";

export const GET = authedRoute({
	handler: () => getAllFurniture(),
});

export const POST = authedRoute({
	body: createFurnitureSchema,
	handler: ({ user, body }) => service.createFurniture(user.id, body),
});
