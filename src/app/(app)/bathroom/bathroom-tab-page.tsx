import { BathroomSection } from "./_components/bathroom-section";
import { CatalogActions } from "./catalog-actions";
import { CATEGORY_META, type BathroomTab } from "./categories";
import { BathroomCatalogContent } from "./page-wrapper";

/** One of the catalog's tabs: All, or a single category's types. */
export function BathroomTabPage({ tab }: { tab: BathroomTab }) {
	return (
		<BathroomSection title={tab ? CATEGORY_META[tab].name : "Catalog"} actions={<CatalogActions tab={tab} />}>
			<BathroomCatalogContent tab={tab} />
		</BathroomSection>
	);
}
