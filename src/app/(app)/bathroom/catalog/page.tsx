import { BathroomSection } from "../_components/bathroom-section";
import { CatalogActions } from "../catalog-actions";
import { BathroomCatalogContent } from "../page-wrapper";

export default function BathroomCatalogPage() {
	return (
		<BathroomSection title="Catalog" actions={<CatalogActions />}>
			<BathroomCatalogContent />
		</BathroomSection>
	);
}
