import { BathroomCategory } from "@/generated/prisma/enums";

import { BathroomTabPage } from "../bathroom-tab-page";

export default function BathroomEyeCarePage() {
	return <BathroomTabPage tab={BathroomCategory.EyeCare} />;
}
