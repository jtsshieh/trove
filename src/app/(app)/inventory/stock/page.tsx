import { getAllBathroomProducts } from "@/app/(app)/bathroom/_data/fetchers";
import { bathroomProductsQueryOptions } from "@/app/(app)/bathroom/_data/queries";

import { InventoryPage } from "../_components/inventory-page";
import { StockContent } from "./stock-content";

export default function StockPage() {
	return (
		<InventoryPage
			title="Stock"
			prefetch={(queryClient) => void queryClient.prefetchQuery({ queryKey: bathroomProductsQueryOptions.queryKey, queryFn: getAllBathroomProducts })}
		>
			<StockContent />
		</InventoryPage>
	);
}
