import { authedRoute } from "@/lib/api/http";
import { getBoard } from "@/lib/domains/places/holdings";

/** The Places board: every place and where every item's units are. */
export const GET = authedRoute({
	handler: ({ user }) => getBoard(user.id),
});
