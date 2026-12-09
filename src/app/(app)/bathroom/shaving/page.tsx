import { BathroomCategory } from "@/generated/prisma/enums";

import { BathroomTabPage } from "../bathroom-tab-page";

export default function BathroomShavingPage() {
	return <BathroomTabPage tab={BathroomCategory.Shaving} />;
}
