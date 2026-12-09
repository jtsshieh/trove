import { addLineSchema } from "@/app/(app)/orders/_data/schemas";
import * as service from "@/app/(app)/orders/_data/service";
import { authedRoute } from "@/lib/api/http";

export const POST = authedRoute({
	body: addLineSchema,
	handler: ({ user, body }) => service.addOrderLine(user.id, body),
});
