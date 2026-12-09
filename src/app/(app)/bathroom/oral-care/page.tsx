import { BathroomCategory } from "@/generated/prisma/enums";

import { BathroomTabPage } from "../bathroom-tab-page";

export default function BathroomOralCarePage() {
	return <BathroomTabPage tab={BathroomCategory.OralCare} />;
}
