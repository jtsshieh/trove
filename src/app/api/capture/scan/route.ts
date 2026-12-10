import { authedRoute } from "@/lib/api/http";
import { scanCaptureSchema } from "@/lib/domains/capture/schemas";
import { scanCapture } from "@/lib/domains/capture/service";

/** A photo to add from: a receipt to review, or one thing for its app's add dialog. */
export const POST = authedRoute({
	body: scanCaptureSchema,
	handler: ({ user, body }) => scanCapture(user.id, body.imageKey),
});
