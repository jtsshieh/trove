import { headers } from "next/headers";

/**
 * Whether cookies should carry the `Secure` flag for this request.
 *
 * Trove answers on two addresses: https://trove.<tailnet>.ts.net (Tailscale serve
 * terminates TLS and sets X-Forwarded-Proto: https) and plain http://<nas-ip>:<port>
 * on the home LAN. A Secure cookie is dropped by the browser over plain HTTP, so
 * only mark it Secure when the request actually came in over HTTPS.
 */
export async function isSecureRequest(): Promise<boolean> {
	if (process.env.NODE_ENV !== "production") return false;
	const h = await headers();
	if (h.get("x-forwarded-proto")?.split(",")[0].trim() === "https") return true;
	// Belt and braces: the Tailscale address is only ever served over HTTPS.
	const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
	return host.split(":")[0].endsWith(".ts.net");
}
