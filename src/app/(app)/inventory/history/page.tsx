import { getCurrentUserSafe } from "@/lib/auth";
import { getHistory } from "@/lib/domains/places/history";
import { HISTORY_PAGE, boardKeys } from "@/lib/places-board-keys";

import { InventoryPage } from "../_components/inventory-page";
import { HistoryContent } from "./history-list";

export default function HistoryPage() {
	return (
		<InventoryPage
			title="History"
			prefetch={(queryClient) =>
				void queryClient.prefetchQuery({
					queryKey: boardKeys.log(HISTORY_PAGE),
					queryFn: async () => getHistory((await getCurrentUserSafe()).id, HISTORY_PAGE),
				})
			}
		>
			<HistoryContent />
		</InventoryPage>
	);
}
