import { BathroomCategory } from "@/generated/prisma/enums";

import { BathroomTabPage } from "../bathroom-tab-page";

export default function BathroomHairBodyPage() {
	return <BathroomTabPage tab={BathroomCategory.HairBody} />;
}
