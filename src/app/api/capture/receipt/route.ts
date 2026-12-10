import { authedRoute } from "@/lib/api/http";
import { confirmReceiptSchema } from "@/lib/domains/capture/schemas";
import { confirmReceipt } from "@/lib/domains/capture/service";

/** A reviewed receipt becomes its order's lines and batches. */
export const POST = authedRoute({
	body: confirmReceiptSchema,
	handler: ({ user, body }) => confirmReceipt(user.id, body),
});
