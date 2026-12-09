/** Query keys for the Places board, shared by the server prefetch and the client. */
export const boardKeys = {
	board: ["places-board"] as const,
	history: (itemId: string) => ["item-history", itemId] as const,
	/** The log across everything: every page of it, and the newest `limit` lines. */
	logs: ["inventory-history"] as const,
	log: (limit: number) => ["inventory-history", limit] as const,
};

/** Lines per page of the log; "Show older" asks for this many more. */
export const HISTORY_PAGE = 100;
