import { BathroomSection } from "../_components/bathroom-section";
import { CreateBathroomProductDialog } from "../bathroom-product-dialogs";
import { BathroomLaunderablesContent } from "../page-wrapper";

export default function BathroomLaunderablesPage() {
	return (
		<BathroomSection title="Launderables" actions={<CreateBathroomProductDialog nature="Launderable" label="Add launderable" />}>
			<BathroomLaunderablesContent />
		</BathroomSection>
	);
}
