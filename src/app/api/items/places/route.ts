import { authedRoute } from "@/lib/api/http";
import { getItemPlaces } from "@/lib/domains/places/holdings";

/** Where each item is kept, by its own record's id, derived from its holdings. */
export const GET = authedRoute({
	handler: ({ user }) => getItemPlaces(user.id),
});
