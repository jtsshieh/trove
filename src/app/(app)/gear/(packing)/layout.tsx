import { PropsWithChildren } from "react";

/** Luggage and containers: the packing pieces, as tabs of Gear. */
export default function PackingGearLayout({ children }: PropsWithChildren) {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">{children}</div>
		</div>
	);
}
