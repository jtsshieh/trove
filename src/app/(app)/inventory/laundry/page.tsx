import { getAllBathroomProducts } from "@/app/(app)/bathroom/_data/fetchers";
import { bathroomProductsQueryOptions } from "@/app/(app)/bathroom/_data/queries";

import { InventoryPage } from "../_components/inventory-page";
import { LaundryContent } from "./laundry-content";

export default function LaundryPage() {
	return (
		<InventoryPage
			title="Laundry"
			prefetch={(queryClient) => void queryClient.prefetchQuery({ queryKey: bathroomProductsQueryOptions.queryKey, queryFn: getAllBathroomProducts })}
		>
			<LaundryContent />
		</InventoryPage>
	);
}
