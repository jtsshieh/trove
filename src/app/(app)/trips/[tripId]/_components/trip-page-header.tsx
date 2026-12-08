import type { ReactNode } from "react";

import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { cn } from "@/lib/utils";

/**
 * Every trip tab's header. The app header already names the trip and the tab, so
 * the title is for screen readers and the actions go to the right of the header's
 * tab row. A description, when a page needs one, is a single quiet line.
 */
export function TripPageHeader({
	title,
	description,
	actions,
	className,
}: {
	title: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
	className?: string;
}) {
	return (
		<>
			<PageTitle>{title}</PageTitle>
			{actions && <HeaderActions>{actions}</HeaderActions>}
			{description && <div className={cn("text-label text-muted-foreground -mt-1 mb-4 truncate font-normal sm:-mt-3", className)}>{description}</div>}
		</>
	);
}
