"use client";

import { LayoutGrid, Rows3 } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";

import { updateUserSettings } from "@/app/(app)/account/_data/api";
import { TileStyle } from "@/generated/prisma/enums";

import { Segmented } from "./segmented";

interface TileStyleContextValue {
	style: TileStyle;
	setStyle: (style: TileStyle) => void;
}

const TileStyleContext = createContext<TileStyleContextValue>({ style: TileStyle.Cards, setStyle: () => {} });

/** The user's tile style for every drag-and-drop board in a trip. */
export function TileStyleProvider({ initial, children }: { initial: TileStyle; children: ReactNode }) {
	const [style, setStyle] = useState<TileStyle>(initial);
	return <TileStyleContext.Provider value={{ style, setStyle }}>{children}</TileStyleContext.Provider>;
}

export function useTileStyle() {
	return useContext(TileStyleContext).style;
}

/** Cards / Rows switch. Optimistic locally, persisted per user. */
export function TileStyleToggle() {
	const { style, setStyle } = useContext(TileStyleContext);
	const [, startTransition] = useTransition();
	const router = useRouter();

	function change(next: TileStyle) {
		setStyle(next);
		startTransition(async () => {
			await updateUserSettings({ tileStyle: next });
			// The style is server-rendered as `initial`; refresh so a later render
			// reads the persisted value.
			router.refresh();
		});
	}

	return (
		<Segmented
			value={style}
			onValueChange={change}
			label="Tile style"
			options={[
				{ value: TileStyle.Cards, icon: <LayoutGrid />, title: "Cards" },
				{ value: TileStyle.Rows, icon: <Rows3 />, title: "Rows" },
			]}
		/>
	);
}
