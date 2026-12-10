import { authedRoute } from "@/lib/api/http";
import { getLinks } from "@/lib/domains/links/service";

/** Every item with its set and host, and the consumable units put on hosts. */
export const GET = authedRoute({
	handler: ({ user }) => getLinks(user.id),
});
