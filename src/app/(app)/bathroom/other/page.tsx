import { BathroomCategory } from "@/generated/prisma/enums";

import { BathroomTabPage } from "../bathroom-tab-page";

export default function BathroomOtherPage() {
	return <BathroomTabPage tab={BathroomCategory.Other} />;
}
