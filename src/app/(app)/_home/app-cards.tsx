import { ArrowUpRight, ChevronRight, Layers, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import React from "react";

import { AppChip } from "@/components/app-chip";
import { accentStyle, getApp, type AppDef } from "@/lib/apps";
import { cn } from "@/lib/utils";

import type { HomeSummary } from "./summary";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Something in an app that wants doing, linked straight to where you'd do it. */
interface Attention {
	app: AppDef;
	label: string;
	href: Route;
	tone: "warn" | "info";
}

interface InventoryCard {
	app: AppDef;
	figure: number;
	unit: string;
	detail?: string;
	attention: Attention[];
}

function inventoryCards(counts: HomeSummary["counts"]): InventoryCard[] {
	const { closet, bathroom } = counts;
	return [
		{
			app: getApp("closet")!,
			figure: closet.pieces,
			unit: closet.pieces === 1 ? "piece" : "pieces",
			detail: `${plural(closet.outfits, "outfit")} · ${closet.gear.toLocaleString()} gear`,
			attention: [],
		},
		{
			app: getApp("bathroom")!,
			figure: bathroom.products,
			unit: bathroom.products === 1 ? "product" : "products",
			attention: [
				...(bathroom.outOfStock
					? [{ app: getApp("bathroom")!, label: `${bathroom.outOfStock} out of stock`, href: "/bathroom/consumables" as Route, tone: "warn" as const }]
					: []),
				...(bathroom.toWash
					? [{ app: getApp("bathroom")!, label: `${bathroom.toWash} to wash`, href: "/bathroom/launderables" as Route, tone: "info" as const }]
					: []),
			],
		},
		{
			app: getApp("electronics")!,
			figure: counts.electronics,
			unit: counts.electronics === 1 ? "item" : "items",
			attention: [],
		},
		{
			app: getApp("gear")!,
			figure: counts.gearItems,
			unit: counts.gearItems === 1 ? "item" : "items",
			attention: [],
		},
		{
			app: getApp("documents")!,
			figure: counts.documents,
			unit: counts.documents === 1 ? "document" : "documents",
			attention: [],
		},
	];
}

/** Everything that wants doing across the apps, for the line under the greeting. */
export function attentionItems(counts: HomeSummary["counts"]): Attention[] {
	return inventoryCards(counts).flatMap((c) => c.attention);
}

/** Tinted square with the app's icon, lit from above. */
export function AppGlyph({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
	return (
		<span className={cn("app-glyph text-brand inline-flex shrink-0 items-center justify-center", className)}>
			<Icon className="size-[55%]" strokeWidth={1.9} />
		</span>
	);
}

/**
 * One inventory app: what it holds at a glance. The whole card is the link.
 */
function InventoryAppCard({ card, index }: { card: InventoryCard; index: number }) {
	const { app } = card;
	return (
		<li className="animate-rise relative" style={{ ...accentStyle(app.accent), animationDelay: `${80 + index * 45}ms` }}>
			<div className="app-card group relative flex h-full flex-col rounded-[18px] p-4">
				<div className="flex items-start justify-between">
					<AppChip app={app} className="size-11" />
					<ArrowUpRight
						aria-hidden
						className="text-muted-foreground size-4 -translate-x-1 translate-y-1 opacity-0 transition duration-(--dur-fast) group-hover:translate-0 group-hover:opacity-100"
					/>
				</div>
				<Link
					href={app.href}
					className="mt-4 text-[15px] font-semibold tracking-[-0.01em] outline-none after:absolute after:inset-0 after:rounded-[18px] focus-visible:after:shadow-[var(--focus-ring)]"
				>
					{app.name}
				</Link>
				<div className="mt-0.5 flex items-baseline gap-1.5">
					<span className="text-[26px] leading-tight font-bold tracking-[-0.025em] tabular-nums">{card.figure.toLocaleString()}</span>
					<span className="text-muted-foreground text-[13px] font-medium">{card.unit}</span>
				</div>
				{card.detail && <p className="text-muted-foreground mt-0.5 truncate text-[12.5px]">{card.detail}</p>}
			</div>
		</li>
	);
}

export function AttentionChip({ item, className }: { item: Attention; className?: string }) {
	return (
		<Link
			href={item.href}
			style={accentStyle(item.app.accent)}
			className={cn(
				"inline-flex h-6.5 items-center gap-1.5 rounded-full pr-1.5 pl-2.5 text-[12px] font-semibold outline-none transition-colors duration-(--dur-fast) focus-visible:shadow-[var(--focus-ring)]",
				item.tone === "warn"
					? "bg-[oklch(0.95_0.05_60)] text-[oklch(0.48_0.13_55)] hover:bg-[oklch(0.92_0.07_60)]"
					: "bg-brand-subtle text-brand hover:bg-[color-mix(in_oklch,var(--brand)_16%,white)]",
				className,
			)}
		>
			<span aria-hidden className={cn("size-1.5 rounded-full", item.tone === "warn" ? "bg-[oklch(0.68_0.16_60)]" : "bg-brand")} />
			{item.label}
			<ChevronRight className="size-3.5 opacity-60" />
		</Link>
	);
}

export function InventoryGrid({ counts }: { counts: HomeSummary["counts"] }) {
	return (
		<ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
			{inventoryCards(counts).map((card, i) => (
				<InventoryAppCard key={card.app.id} card={card} index={i} />
			))}
		</ul>
	);
}

/** The rest: all trips, templates, and the system apps, as compact rows. */
export function MoreLinks({ upcoming, isAdmin }: { upcoming: number; isAdmin: boolean }) {
	const trips = getApp("trips")!;
	const admin = getApp("admin")!;
	const account = getApp("account")!;
	const rows: { key: string; app: AppDef; icon?: LucideIcon; name: string; detail: string; href: Route }[] = [
		{ key: "trips", app: trips, name: "All trips", detail: upcoming ? `${upcoming} coming up` : "None coming up", href: "/trips" },
		{ key: "templates", app: trips, icon: Layers, name: "Templates", detail: "Reusable packing lists", href: "/trips/templates" },
		{ key: "account", app: account, name: "Account", detail: "Profile, passkeys, password", href: "/account" },
		...(isAdmin ? [{ key: "admin", app: admin, name: "Admin", detail: "Users and system", href: "/admin" as Route }] : []),
	];
	return (
		<ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
			{rows.map((r, i) => (
				<li key={r.key} className="animate-rise" style={{ ...accentStyle(r.app.accent), animationDelay: `${280 + i * 40}ms` }}>
					<Link href={r.href} className="app-row group flex items-center gap-3 rounded-[14px] p-2.5 pr-3 outline-none focus-visible:shadow-[var(--focus-ring)]">
						{r.icon ? <AppGlyph icon={r.icon} className="size-9 rounded-[11px]" /> : <AppChip app={r.app} className="size-9" />}
						<span className="min-w-0 flex-1">
							<span className="block truncate text-[13.5px] font-semibold">{r.name}</span>
							<span className="text-muted-foreground block truncate text-[12px]">{r.detail}</span>
						</span>
						<ChevronRight className="text-muted-foreground size-4 shrink-0 transition-transform duration-(--dur-fast) group-hover:translate-x-0.5" />
					</Link>
				</li>
			))}
		</ul>
	);
}
