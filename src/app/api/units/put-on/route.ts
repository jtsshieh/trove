import { authedRoute } from "@/lib/api/http";
import { putOnSchema } from "@/lib/domains/links/schemas";
import { putOn } from "@/lib/domains/links/service";

/** Put one unit of a consumable on a host (a screen protector on a phone). */
export const POST = authedRoute({
	body: putOnSchema,
	handler: ({ user, body }) => putOn(user.id, body),
});
