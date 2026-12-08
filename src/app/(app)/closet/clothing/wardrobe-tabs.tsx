"use client";

import { HeaderActions } from "@/components/app-shell/header-slots";
import { Suspense, useState, type ReactNode } from "react";

import { DisplayModeProvider } from "@/components/display-mode";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { DisplayMode } from "@/generated/prisma/enums";

import { CreateBrandDialog } from "./brands/brand-dialogs";
import { ClothesTabActions } from "./clothes-tab-actions";

export function WardrobeTabs({ clothes, brands, types, displayMode }: { clothes: ReactNode; brands: ReactNode; types: ReactNode; displayMode: DisplayMode }) {
	const [tab, setTab] = useState("clothes");

	return (
		<DisplayModeProvider initial={displayMode}>
			<Tabs value={tab} onValueChange={(value) => setTab(value as string)} className="flex-1">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<TabsList>
						<TabsTrigger value="clothes">Clothes</TabsTrigger>
						<TabsTrigger value="brands">Brands</TabsTrigger>
						<TabsTrigger value="types">Types</TabsTrigger>
					</TabsList>
					<HeaderActions>
						{tab === "clothes" && (
							<Suspense fallback={<ClothesTabActionsSkeleton />}>
								<ClothesTabActions />
							</Suspense>
						)}
						{tab === "brands" && <CreateBrandDialog />}
						{/* The Types tab carries its own add/remove controls. */}
					</HeaderActions>
				</div>
				<TabsContent value="clothes" className="mt-4 flex flex-col">
					{clothes}
				</TabsContent>
				<TabsContent value="brands" className="mt-4 flex flex-col">
					{brands}
				</TabsContent>
				<TabsContent value="types" className="mt-4 flex flex-col">
					{types}
				</TabsContent>
			</Tabs>
		</DisplayModeProvider>
	);
}

/** Button-sized placeholders matching the Bulk add + Add Clothing triggers. */
function ClothesTabActionsSkeleton() {
	return (
		<>
			<Skeleton className="size-9 sm:h-10 sm:w-28" />
			<Skeleton className="size-9 sm:h-10 sm:w-36" />
		</>
	);
}
