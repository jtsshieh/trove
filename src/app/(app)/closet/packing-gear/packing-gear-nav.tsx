"use client";

import { Box, Luggage } from "lucide-react";

import { SegmentedNav } from "@/components/segmented-nav";

/** Luggage | Containers, as a sliding segmented control. */
export function PackingGearNav() {
	return (
		<SegmentedNav
			label="Packing gear"
			items={[
				{ href: "/closet/packing-gear/luggage", label: "Luggage", icon: <Luggage /> },
				{ href: "/closet/packing-gear/containers", label: "Containers", icon: <Box /> },
			]}
		/>
	);
}
