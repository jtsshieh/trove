"use client";

import { Shapes, Shirt, Tag } from "lucide-react";

import { SegmentedNav } from "@/components/segmented-nav";

/** Clothes | Brands | Types, as a sliding segmented control over real routes. */
export function ClothingNav() {
	return (
		<SegmentedNav
			label="Clothing"
			items={[
				{ href: "/closet/clothing", label: "Clothes", icon: <Shirt /> },
				{ href: "/closet/clothing/brands", label: "Brands", icon: <Tag /> },
				{ href: "/closet/clothing/types", label: "Types", icon: <Shapes /> },
			]}
		/>
	);
}
