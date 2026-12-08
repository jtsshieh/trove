import { PropsWithChildren } from "react";

import { PageTitle } from "@/components/app-shell/header-slots";

import { ClothingNav } from "./_components/clothing-nav";

/** Clothes | Brands | Types share one frame: the segmented switcher, then the page. */
export default function ClothingLayout({ children }: PropsWithChildren) {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<PageTitle>Clothing</PageTitle>
				<ClothingNav />
				<div className="mt-5 flex flex-1 flex-col">{children}</div>
			</div>
		</div>
	);
}
