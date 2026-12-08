import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";

import { isSecureRequest } from "@/lib/auth/secure-cookie";
import { prisma } from "@/lib/db.server";

/** WebAuthn challenges live for 5 minutes (keyed by the `session` cookie). */
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export async function createChallengeSession(challenge: string) {
	const cookieStore = await cookies();
	const cookie = cookieStore.get("session");
	if (cookie) await deleteChallengeSession();

	const sessionId = randomBytes(16).toString("base64url");
	cookieStore.set("session", sessionId, {
		httpOnly: true,
		secure: await isSecureRequest(),
		maxAge: CHALLENGE_TTL_MS / 1000,
		path: "/",
	});

	const now = new Date();
	await prisma.$transaction([
		// Sweep abandoned challenges so the table stays tiny.
		prisma.authChallenge.deleteMany({ where: { expiresAt: { lt: now } } }),
		prisma.authChallenge.create({
			data: {
				id: sessionId,
				challenge,
				expiresAt: new Date(now.getTime() + CHALLENGE_TTL_MS),
			},
		}),
	]);
}

export async function getChallengeSession() {
	const cookieStore = await cookies();
	const cookie = cookieStore.get("session");
	if (!cookie) return;

	const row = await prisma.authChallenge.findUnique({
		where: { id: cookie.value },
	});
	if (!row || row.expiresAt < new Date()) return;

	return row.challenge;
}

export async function deleteChallengeSession() {
	const cookieStore = await cookies();
	const cookie = cookieStore.get("session");
	if (!cookie) return;

	await prisma.authChallenge.deleteMany({ where: { id: cookie.value } });
	cookieStore.delete("session");
}
