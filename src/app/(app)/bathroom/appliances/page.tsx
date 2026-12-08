import { BathroomSection } from "../_components/bathroom-section";
import { CreateBathroomProductDialog } from "../bathroom-product-dialogs";
import { BathroomAppliancesContent } from "../page-wrapper";

export default function BathroomAppliancesPage() {
	return (
		<BathroomSection title="Appliances" actions={<CreateBathroomProductDialog nature="Appliance" label="Add appliance" />}>
			<BathroomAppliancesContent />
		</BathroomSection>
	);
}
