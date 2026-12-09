import { scanLuggageImageSchema } from "@/app/(app)/gear/(packing)/luggage/_data/schemas";
import * as service from "@/app/(app)/gear/(packing)/luggage/_data/service";
import { authedRoute } from "@/lib/api/http";

export const POST = authedRoute({
	body: scanLuggageImageSchema,
	handler: ({ body }) => service.scanLuggageImage(body.imageKey),
});
