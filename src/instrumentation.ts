/** Runs once when the server starts (Node runtime only; see instrumentation-node). */
export async function register() {
	if (process.env.NEXT_RUNTIME !== "nodejs") return;
	if (process.env.NODE_ENV !== "production") return;
	const { migrateOnStartup, watchIncoming } = await import("./instrumentation-node");
	await watchIncoming();
	migrateOnStartup();
}
