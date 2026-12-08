import { BathroomSection } from "../_components/bathroom-section";
import { CreateBathroomProductDialog } from "../bathroom-product-dialogs";
import { BathroomConsumablesContent } from "../page-wrapper";

export default function BathroomConsumablesPage() {
	return (
		<BathroomSection title="Consumables" actions={<CreateBathroomProductDialog nature="Consumable" label="Add consumable" />}>
			<BathroomConsumablesContent />
		</BathroomSection>
	);
}
