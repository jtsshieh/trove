import { getAllBathroomProducts } from "@/app/(app)/bathroom/_data/fetchers";
import { bathroomProductsQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { getCurrentUserSafe } from "@/lib/auth";
import { getBoard } from "@/lib/domains/places/holdings";
import { boardKeys } from "@/lib/places-board-keys";

import { InventoryPage } from "../_components/inventory-page";
import { SearchContent } from "./search-list";

export default function SearchPage() {
	return (
		<InventoryPage
			title="Find"
			prefetch={(queryClient) => {
				void queryClient.prefetchQuery({ queryKey: boardKeys.board, queryFn: async () => getBoard((await getCurrentUserSafe()).id) });
				void queryClient.prefetchQuery({ queryKey: bathroomProductsQueryOptions.queryKey, queryFn: getAllBathroomProducts });
			}}
		>
			<SearchContent />
		</InventoryPage>
	);
}
