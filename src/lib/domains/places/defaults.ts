import { rankAfter } from "../../dnd/lexorank";

/** The places every new user starts with, in order. */
export const DEFAULT_PLACE_NAMES = ["Home", "Storage", "Dorm"];

/** Nested-create data for a new user's starting places. */
export function defaultPlacesCreate() {
	let order: string | null = null;
	return {
		create: DEFAULT_PLACE_NAMES.map((name) => {
			order = rankAfter(order);
			return { name, order };
		}),
	};
}
