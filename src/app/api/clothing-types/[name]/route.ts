import { authedRoute } from "@/lib/api/http";
import { clothingTypeNameParamSchema, updateClothingTypeSchema } from "@/lib/domains/clothing-types/schemas";
import * as service from "@/lib/domains/clothing-types/service";

// Change a type's sizing scale.
export const PATCH = authedRoute({
	params: clothingTypeNameParamSchema,
	body: updateClothingTypeSchema,
	handler: ({ user, params, body }) => service.updateClothingType(user.id, params.name, body),
});

// Delete a type from the caller's own catalog (409s if any of their pieces use it).
export const DELETE = authedRoute({
	params: clothingTypeNameParamSchema,
	handler: ({ user, params }) => service.deleteClothingType(user.id, params.name),
});
