import { authedRoute } from "@/lib/api/http";
import { attachSchema } from "@/lib/domains/links/schemas";
import { attach } from "@/lib/domains/links/service";

/** Attach items to a host: they go wherever it goes. */
export const POST = authedRoute({
	body: attachSchema,
	handler: ({ user, body }) => attach(user.id, body),
});
