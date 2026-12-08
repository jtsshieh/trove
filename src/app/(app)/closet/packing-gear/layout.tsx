import { PageTitle } from "@/components/app-shell/header-slots";
import { PropsWithChildren } from "react";

import { PackingGearNav } from "./packing-gear-nav";

export default function PackingGearLayout({ children }: PropsWithChildren) {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<PageTitle>Packing Gear</PageTitle>
				<PackingGearNav />
				<div className="mt-4 flex flex-1 flex-col">{children}</div>
			</div>
		</div>
	);
}
