"use client";

import { ChevronDown, Plus } from "lucide-react";
import { useState } from "react";

import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { TileStyleToggle } from "@/components/tile-style";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuGroup, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { FurnitureKind } from "@/generated/prisma/enums";

import { CreateFurnitureDialog } from "./furniture-dialogs";
import { HOME_TABS, KIND_META, homeTab, type HomeTabSlug } from "./kinds";
import { FurnitureListContent } from "./page-wrapper";

/** Add item in the header, then the tab's list. */
export function HomeHeader({ tab = "" }: { tab?: HomeTabSlug }) {
	const { name } = homeTab(tab);
	return (
		<>
			<PageTitle>{tab ? name : "Home"}</PageTitle>
			<HeaderActions>
				<TileStyleToggle />
				<AddItemMenu tab={tab} />
			</HeaderActions>
			<FurnitureListContent tab={tab} />
		</>
	);
}

/**
 * Add item: a menu of every kind, grouped by the tab it lands on, with this
 * tab's kinds first. Tabs with nothing in them are hidden, so this is how their
 * first item gets added; the dialog then opens on the tab that item belongs to.
 */
function AddItemMenu({ tab }: { tab: HomeTabSlug }) {
	const [kind, setKind] = useState<FurnitureKind | null>(null);
	const [open, setOpen] = useState(false);
	const tabs = [homeTab(tab), ...HOME_TABS.filter((t) => t.slug !== tab)];
	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger render={<Button />}>
					<Plus />
					Add item
					<ChevronDown className="-mr-0.5 opacity-70" />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-56">
					{tabs.map((t) => (
						<DropdownMenuGroup key={t.slug}>
							<DropdownMenuLabel>{t.name}</DropdownMenuLabel>
							{t.kinds.map((k) => {
								const Icon = KIND_META[k].icon;
								return (
									<DropdownMenuItem
										key={k}
										onClick={() => {
											setKind(k);
											setOpen(true);
										}}
									>
										<Icon className="text-muted-foreground" />
										{KIND_META[k].label}
									</DropdownMenuItem>
								);
							})}
						</DropdownMenuGroup>
					))}
				</DropdownMenuContent>
			</DropdownMenu>
			<CreateFurnitureDialog kind={kind} open={open} onOpenChange={setOpen} />
		</>
	);
}
