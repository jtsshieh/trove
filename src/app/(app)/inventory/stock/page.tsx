import { getAllSupplies } from "@/app/(app)/bathroom/_data/fetchers";
import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";

import { InventoryPage } from "../_components/inventory-page";
import { StockContent } from "./stock-content";

export default function StockPage() {
	return (
		<InventoryPage
			title="Stock"
			prefetch={(queryClient) => void queryClient.prefetchQuery({ queryKey: suppliesQueryOptions.queryKey, queryFn: getAllSupplies })}
		>
			<StockContent />
		</InventoryPage>
	);
}
