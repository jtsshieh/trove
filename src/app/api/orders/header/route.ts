import { editHeaderSchema } from "@/app/(app)/orders/_data/schemas";
import * as service from "@/app/(app)/orders/_data/service";
import { authedRoute } from "@/lib/api/http";

export const PATCH = authedRoute({
	body: editHeaderSchema,
	handler: ({ user, body }) => service.editOrderHeader(user.id, body),
});
