"use client";

import * as React from "react";
import { Select as SelectPrimitive } from "@base-ui/react/select";

import { Glider, useGlide } from "@/components/glider";
import { cn } from "@/lib/utils";
import { ChevronDownIcon, CheckIcon, ChevronsUpDownIcon, ChevronUpIcon } from "lucide-react";

const Select = SelectPrimitive.Root;

const pickHighlighted = (c: HTMLElement) => c.querySelector("[data-slot=select-item][data-highlighted]");

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
	return <SelectPrimitive.Group data-slot="select-group" className={cn("scroll-my-1 not-first:mt-1", className)} {...props} />;
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
	return <SelectPrimitive.Value data-slot="select-value" className={cn("flex flex-1 text-left", className)} {...props} />;
}

function SelectTrigger({
	className,
	size = "default",
	children,
	...props
}: SelectPrimitive.Trigger.Props & {
	size?: "sm" | "default";
}) {
	return (
		<SelectPrimitive.Trigger
			data-slot="select-trigger"
			data-size={size}
			className={cn(
				"raised flex w-fit items-center justify-between gap-1.5 rounded-(--control-radius) text-label py-2 pr-1.5 pl-2.5 whitespace-nowrap transition-[box-shadow] duration-[var(--dur-fast)] outline-none select-none hover:shadow-(--shadow-raised-hover) focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:shadow-[0_0_0_1px_var(--destructive)] data-popup-open:shadow-(--shadow-pressed) data-placeholder:font-normal data-placeholder:text-muted-foreground data-[size=default]:h-8 data-[size=sm]:h-7 data-[size=sm]:rounded-[8px] *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
				className,
			)}
			{...props}
		>
			{children}
			<SelectPrimitive.Icon className="text-muted-foreground pointer-events-none flex">
				<ChevronsUpDownIcon className="size-3.5" />
			</SelectPrimitive.Icon>
		</SelectPrimitive.Trigger>
	);
}

function SelectContent({
	className,
	children,
	side = "bottom",
	sideOffset = 4,
	align = "center",
	alignOffset = 0,
	alignItemWithTrigger = false,
	...props
}: SelectPrimitive.Popup.Props & Pick<SelectPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger">) {
	const [popup, setPopup] = React.useState<HTMLDivElement | null>(null);
	const highlight = useGlide(popup, pickHighlighted);
	return (
		<SelectPrimitive.Portal>
			<SelectPrimitive.Positioner
				side={side}
				sideOffset={sideOffset}
				align={align}
				alignOffset={alignOffset}
				alignItemWithTrigger={alignItemWithTrigger}
				className="isolate z-50"
			>
				{/* Opens below its field and scales out of it, like every other popover. */}
				<SelectPrimitive.Popup
					ref={setPopup}
					data-slot="select-content"
					className={cn(
						"glass relative isolate z-50 max-h-(--available-height) w-(--anchor-width) min-w-40 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-[12px] p-1.5 text-popover-foreground outline-none [scrollbar-width:thin]",
						"transition-[opacity,transform] duration-(--dur-popover) ease-(--ease-out) data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:duration-(--dur-exit) data-starting-style:scale-[0.96] data-starting-style:opacity-0 data-[side=bottom]:data-starting-style:-translate-y-1 data-[side=top]:data-starting-style:translate-y-1",
						className,
					)}
					{...props}
				>
					{/* One accent-tinted highlight glides to the row the pointer or arrow keys land on. */}
					<Glider state={highlight} className="bg-brand/[0.13] rounded-[8px]" />
					<SelectScrollUpButton />
					<SelectPrimitive.List>{children}</SelectPrimitive.List>
					<SelectScrollDownButton />
				</SelectPrimitive.Popup>
			</SelectPrimitive.Positioner>
		</SelectPrimitive.Portal>
	);
}

function SelectLabel({ className, ...props }: SelectPrimitive.GroupLabel.Props) {
	return <SelectPrimitive.GroupLabel data-slot="select-label" className={cn("text-eyebrow px-2 pt-1.5 pb-1 text-muted-foreground", className)} {...props} />;
}

/** A row; the popup's glider marks the highlighted one. The chosen row's check pops in. */
function SelectItem({ className, children, ...props }: SelectPrimitive.Item.Props) {
	return (
		<SelectPrimitive.Item
			data-slot="select-item"
			className={cn(
				"text-label relative flex min-h-8 w-full cursor-default items-center gap-2 rounded-[8px] py-1 pr-8 pl-2 font-normal outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-45 data-highlighted:text-accent-foreground data-selected:font-medium [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
				className,
			)}
			{...props}
		>
			<SelectPrimitive.ItemText className="relative flex flex-1 shrink-0 items-center gap-2 whitespace-nowrap">{children}</SelectPrimitive.ItemText>
			<SelectPrimitive.ItemIndicator render={<span className="text-brand pointer-events-none absolute right-2 flex size-4 items-center justify-center" />}>
				<CheckIcon className="pointer-events-none animate-[check-pop_280ms_var(--ease-out)]" />
			</SelectPrimitive.ItemIndicator>
		</SelectPrimitive.Item>
	);
}

function SelectSeparator({ className, ...props }: SelectPrimitive.Separator.Props) {
	return (
		<SelectPrimitive.Separator data-slot="select-separator" className={cn("pointer-events-none -mx-1.5 my-1 h-px bg-black/[0.07]", className)} {...props} />
	);
}

function SelectScrollUpButton({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.ScrollUpArrow>) {
	return (
		<SelectPrimitive.ScrollUpArrow
			data-slot="select-scroll-up-button"
			className={cn("top-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg:not([class*='size-'])]:size-4", className)}
			{...props}
		>
			<ChevronUpIcon />
		</SelectPrimitive.ScrollUpArrow>
	);
}

function SelectScrollDownButton({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.ScrollDownArrow>) {
	return (
		<SelectPrimitive.ScrollDownArrow
			data-slot="select-scroll-down-button"
			className={cn("bottom-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg:not([class*='size-'])]:size-4", className)}
			{...props}
		>
			<ChevronDownIcon />
		</SelectPrimitive.ScrollDownArrow>
	);
}

export {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectScrollDownButton,
	SelectScrollUpButton,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
};
