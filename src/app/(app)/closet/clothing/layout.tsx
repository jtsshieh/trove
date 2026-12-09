import { PropsWithChildren } from "react";

import { PageTitle } from "@/components/app-shell/header-slots";

import { ClothingNav } from "./_components/clothing-nav";

/** Clothes, Brands and Types share one frame; Brands and Types add a way back to Clothes. */
export default function ClothingLayout({ children }: PropsWithChildren) {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<PageTitle>Clothing</PageTitle>
				<ClothingNav />
				<div className="flex flex-1 flex-col">{children}</div>
			</div>
		</div>
	);
}
