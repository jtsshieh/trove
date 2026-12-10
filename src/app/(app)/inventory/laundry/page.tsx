import { getAllSupplies } from "@/app/(app)/bathroom/_data/fetchers";
import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";

import { InventoryPage } from "../_components/inventory-page";
import { LaundryContent } from "./laundry-content";

export default function LaundryPage() {
	return (
		<InventoryPage
			title="Laundry"
			prefetch={(queryClient) => void queryClient.prefetchQuery({ queryKey: suppliesQueryOptions.queryKey, queryFn: getAllSupplies })}
		>
			<LaundryContent />
		</InventoryPage>
	);
}
