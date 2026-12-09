import { getAllBathroomUnits } from "@/app/(app)/bathroom/_data/fetchers";
import { bathroomUnitsQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { getCurrentUserSafe } from "@/lib/auth";
import { getBoard } from "@/lib/domains/places/holdings";
import { boardKeys } from "@/lib/places-board-keys";

import { InventoryPage } from "../_components/inventory-page";
import { OutContent } from "./out-list";

export default function OutPage() {
	return (
		<InventoryPage
			title="Out"
			prefetch={(queryClient) => {
				void queryClient.prefetchQuery({ queryKey: boardKeys.board, queryFn: async () => getBoard((await getCurrentUserSafe()).id) });
				void queryClient.prefetchQuery({ queryKey: bathroomUnitsQueryOptions.queryKey, queryFn: getAllBathroomUnits });
			}}
		>
			<OutContent />
		</InventoryPage>
	);
}
