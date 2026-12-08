"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";
import { motion, useReducedMotion } from "motion/react";
import { createContext, use, useId, useState } from "react";

import { GLIDE, INSTANT } from "@/lib/motion";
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

/** Shared by a list's tabs so one pill (and one hover pill) can travel between them. */
const TabsListContext = createContext<{ id: string; variant: "default" | "line"; hovered: string | null; setHovered: (v: string | null) => void }>({
	id: "",
	variant: "default",
	hovered: null,
	setHovered: () => {},
});

/**
 * The selected tab is marked by one raised pill (an accent underline in the
 * `line` variant) that glides between tabs on the same spring as Segmented,
 * with a faint hover pill following the pointer.
 */
function TabsList({ className, variant = "default", children, ...props }: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
	const id = useId();
	const [hovered, setHovered] = useState<string | null>(null);
	return (
		<TabsListContext value={{ id, variant: variant ?? "default", hovered, setHovered }}>
			<TabsPrimitive.List
				data-slot="tabs-list"
				data-variant={variant}
				onPointerLeave={() => setHovered(null)}
				className={cn("relative", tabsListVariants({ variant }), className)}
				{...props}
			>
				{children}
			</TabsPrimitive.List>
		</TabsListContext>
	);
}

function TabsTrigger({ className, value, children, ...props }: TabsPrimitive.Tab.Props) {
	const { id, variant, hovered, setHovered } = use(TabsListContext);
	const reduce = useReducedMotion();
	const spring = reduce ? INSTANT : GLIDE;
	const key = String(value);
	return (
		<TabsPrimitive.Tab
			data-slot="tabs-trigger"
			value={value}
			onPointerEnter={() => setHovered(key)}
			className={cn(
				"group/tab relative inline-flex h-full flex-1 items-center justify-center rounded-[7px] border border-transparent px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap text-foreground/60 outline-none transition-colors duration-(--dur-fast) group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start hover:text-foreground focus-visible:shadow-[var(--focus-ring)] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-active:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-active:[&_svg]:text-primary",
				className,
			)}
			render={(renderProps, state) => (
				<button {...renderProps}>
					{variant === "default" && hovered === key && !state.active && (
						<motion.span
							layoutId={`${id}-hover`}
							aria-hidden
							className="absolute inset-0 rounded-[7px] bg-white/55"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							transition={{ layout: spring, opacity: { duration: 0.12 } }}
						/>
					)}
					{state.active &&
						(variant === "line" ? (
							<motion.span layoutId={`${id}-pill`} aria-hidden className="bg-primary absolute inset-x-1 bottom-[-5px] h-0.5 rounded-full" transition={spring} />
						) : (
							<motion.span layoutId={`${id}-pill`} aria-hidden className="pill absolute inset-0 rounded-[7px]" transition={spring} />
						))}
					{/* Shrinks on press; kept off the button, whose box the pill measures. */}
					<span className="relative inline-flex items-center gap-1.5 transition-transform duration-(--dur-fast) group-active/tab:scale-[0.96]">
						{renderProps.children}
					</span>
				</button>
			)}
			{...props}
		>
			{children}
		</TabsPrimitive.Tab>
	);
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
	return <TabsPrimitive.Panel data-slot="tabs-content" className={cn("flex-1 text-sm outline-none", className)} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants };
