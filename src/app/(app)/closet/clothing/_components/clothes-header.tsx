"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { MoreHorizontal, Shapes, Tag } from "lucide-react";
import { useRouter } from "next/navigation";

import { HeaderActions, HeaderMeta } from "@/components/app-shell/header-slots";
import { TileStyleToggle } from "@/components/tile-style";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { BulkAddDialog } from "../bulk-add-dialog";
import { CreateClothingDialog } from "../clothing-dialogs";
import { brandsQueryOptions, clothingTypesQueryOptions } from "../_data/queries";

/** The clothes page's header: a piece count, the Cards/Rows style, Bulk add, the primary Add clothing, and a menu to manage brands and types. */
export function ClothesHeader() {
	const { data: brands } = useSuspenseQuery(brandsQueryOptions);
	const { data: types } = useSuspenseQuery(clothingTypesQueryOptions);
	const pieces = types.reduce((sum, t) => sum + t.clothes.length, 0);

	return (
		<>
			{pieces > 0 && (
				<HeaderMeta>
					{pieces} {pieces === 1 ? "piece" : "pieces"}
				</HeaderMeta>
			)}
			<HeaderActions>
				<TileStyleToggle />
				<BulkAddDialog brands={brands} types={types} />
				<CreateClothingDialog brands={brands} types={types} />
				<ClothesMenu />
			</HeaderActions>
		</>
	);
}

/** Brands and Types are list upkeep, not browsing: they live behind this menu. */
function ClothesMenu() {
	const router = useRouter();
	return (
		<DropdownMenu>
			<DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="More clothing options" />}>
				<MoreHorizontal />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-44">
				<DropdownMenuItem onClick={() => router.push("/closet/clothing/brands")}>
					<Tag />
					Manage brands
				</DropdownMenuItem>
				<DropdownMenuItem onClick={() => router.push("/closet/clothing/types")}>
					<Shapes />
					Manage types
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
