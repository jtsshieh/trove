"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";
import { useCallback, useState } from "react";

import { Glider, useGlide, useHoverTarget } from "@/components/glider";
import { cn } from "@/lib/utils";

function Tabs({ className, orientation = "horizontal", ...props }: TabsPrimitive.Root.Props) {
	return (
		<TabsPrimitive.Root
			data-slot="tabs"
			data-orientation={orientation}
			className={cn("group/tabs flex gap-2 data-horizontal:flex-col", className)}
			{...props}
		/>
	);
}

const tabsListVariants = cva(
	"group/tabs-list inline-flex w-fit items-center justify-center rounded-(--control-radius) p-[2px] text-muted-foreground group-data-horizontal/tabs:h-8 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none",
	{
		variants: {
			variant: {
				default: "recessed",
				line: "gap-1 bg-transparent",
			},
		},
		defaultVariants: {
			variant: "default",
		},
	},
);

const isSelected = (el: Element) => el.getAttribute("aria-selected") === "true";
const pickSelected = (c: HTMLElement) => c.querySelector('[role="tab"][aria-selected="true"]');

/**
 * The selected tab is marked by one raised pill (an accent underline in the
 * `line` variant) that glides between tabs, with a faint hover highlight that
 * follows the pointer. Both are single persistent elements (see Glider), so
 * nothing flickers as they cross the labels.
 */
function TabsList({ className, variant = "default", children, ...props }: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
	const [list, setList] = useState<HTMLDivElement | null>(null);
	const pill = useGlide(list, pickSelected);
	const hover = useHoverTarget(
		'[role="tab"]',
		useCallback((el: Element) => variant !== "line" && isSelected(el), [variant]),
	);
	const hoverBox = useGlide(list, hover.pick);
	return (
		<TabsPrimitive.List
			ref={setList}
			data-slot="tabs-list"
			data-variant={variant}
			{...hover.handlers}
			className={cn("relative", tabsListVariants({ variant }), className)}
			{...props}
		>
			{variant === "line" ? (
				<>
					<Glider state={hoverBox} shape="underline" inset={4} className="bg-brand/30 rounded-full" />
					<Glider state={pill} shape="underline" inset={4} className="bg-brand rounded-full" />
				</>
			) : (
				<>
					<Glider state={hoverBox} className="rounded-[7px] bg-white/55" />
					<Glider state={pill} className="pill rounded-[7px]" />
				</>
			)}
			{children}
		</TabsPrimitive.List>
	);
}

function TabsTrigger({ className, children, ...props }: TabsPrimitive.Tab.Props) {
	return (
		<TabsPrimitive.Tab
			data-slot="tabs-trigger"
			className={cn(
				"group/tab relative inline-flex h-full flex-1 items-center justify-center rounded-[7px] border border-transparent px-2.5 py-0.5 text-label whitespace-nowrap text-foreground/60 outline-none group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start hover:text-foreground focus-visible:shadow-[var(--focus-ring)] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-active:text-brand-ink [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-active:[&_svg]:text-brand",
				className,
			)}
			{...props}
		>
			{/* Shrinks on press; kept off the tab, whose box the pill measures. */}
			<span className="relative inline-flex items-center gap-1.5 transition-transform duration-(--dur-fast) group-active/tab:scale-[0.96]">{children}</span>
		</TabsPrimitive.Tab>
	);
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
	return <TabsPrimitive.Panel data-slot="tabs-content" className={cn("flex-1 text-sm outline-none", className)} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants };
