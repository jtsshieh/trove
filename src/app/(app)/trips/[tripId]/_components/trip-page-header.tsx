import type { ReactNode } from "react";

import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { cn } from "@/lib/utils";

/**
 * Every trip tab's header. The app header already names the trip and the tab, so
 * the title is for screen readers, the actions go to the right of the header's tab
 * row, and only the description shows here: one quiet line saying what to do.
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
			{description && <div className={cn("text-muted-foreground -mt-1 mb-4 truncate text-[13px] sm:-mt-3", className)}>{description}</div>}
		</>
	);
}
