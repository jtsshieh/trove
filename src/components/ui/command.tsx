"use client";

import * as React from "react";
import { Command as CommandPrimitive } from "cmdk";

import { Glider, useGlide } from "@/components/glider";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchIcon, CheckIcon } from "lucide-react";

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
	return <CommandPrimitive data-slot="command" className={cn("flex size-full flex-col overflow-hidden text-popover-foreground", className)} {...props} />;
}

function CommandDialog({
	title = "Command Palette",
	description = "Search for a command to run...",
	children,
	className,
	showCloseButton = false,
	...props
}: Omit<React.ComponentProps<typeof Dialog>, "children"> & {
	title?: string;
	description?: string;
	className?: string;
	showCloseButton?: boolean;
	children: React.ReactNode;
}) {
	return (
		<Dialog {...props}>
			<DialogHeader className="sr-only">
				<DialogTitle>{title}</DialogTitle>
				<DialogDescription>{description}</DialogDescription>
			</DialogHeader>
			<DialogContent className={cn("top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0", className)} showCloseButton={showCloseButton}>
				{children}
			</DialogContent>
		</Dialog>
	);
}

/** The search field: borderless, across the top, with a hairline below. */
function CommandInput({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Input>) {
	return (
		<div data-slot="command-input-wrapper" className="flex h-10 shrink-0 items-center gap-2 border-b border-black/[0.07] px-3">
			<SearchIcon className="text-muted-foreground size-4 shrink-0" />
			<CommandPrimitive.Input
				data-slot="command-input"
				className={cn(
					"placeholder:text-muted-foreground h-full w-full bg-transparent text-[13.5px] outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
					className,
				)}
				{...props}
			/>
		</div>
	);
}

const pickHighlighted = (c: HTMLElement) => c.querySelector('[cmdk-item][data-selected="true"]');

/** The scrolling list. One accent-tinted highlight glides to the row the pointer or arrow keys land on. */
function CommandList({ className, children, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
	const [list, setList] = React.useState<HTMLDivElement | null>(null);
	const highlight = useGlide(list, pickHighlighted);
	return (
		<CommandPrimitive.List
			ref={setList}
			data-slot="command-list"
			className={cn("relative max-h-72 scroll-py-1.5 overflow-x-hidden overflow-y-auto p-1.5 outline-none [scrollbar-width:thin]", className)}
			{...props}
		>
			<Glider state={highlight} className="bg-brand/[0.13] rounded-[8px]" />
			{children}
		</CommandPrimitive.List>
	);
}

function CommandEmpty({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Empty>) {
	return (
		<CommandPrimitive.Empty data-slot="command-empty" className={cn("text-muted-foreground animate-rise py-8 text-center text-[13px]", className)} {...props} />
	);
}

function CommandGroup({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Group>) {
	return (
		<CommandPrimitive.Group
			data-slot="command-group"
			className={cn(
				"text-foreground not-first:mt-1 **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:pt-1.5 **:[[cmdk-group-heading]]:pb-1 **:[[cmdk-group-heading]]:text-[11.5px] **:[[cmdk-group-heading]]:font-semibold **:[[cmdk-group-heading]]:text-muted-foreground",
				className,
			)}
			{...props}
		/>
	);
}

function CommandSeparator({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Separator>) {
	return <CommandPrimitive.Separator data-slot="command-separator" className={cn("-mx-1.5 my-1 h-px bg-black/[0.07]", className)} {...props} />;
}

/** A row; the list's glider marks the highlighted one. A ticked row's check pops in. */
function CommandItem({ className, children, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) {
	return (
		<CommandPrimitive.Item
			data-slot="command-item"
			className={cn(
				"group/command-item relative flex min-h-8 cursor-default items-center gap-2 rounded-[8px] px-2 py-1 text-[13.5px] outline-hidden select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-45 data-selected:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
				className,
			)}
			{...props}
		>
			<span className="relative flex min-w-0 flex-1 items-center gap-2">{children}</span>
			<CheckIcon className="text-brand relative ml-auto hidden size-4 group-has-data-[slot=command-shortcut]/command-item:hidden group-data-[checked=true]/command-item:block group-data-[checked=true]/command-item:animate-[check-pop_280ms_var(--ease-out)]" />
		</CommandPrimitive.Item>
	);
}

function CommandShortcut({ className, ...props }: React.ComponentProps<"span">) {
	return (
		<span
			data-slot="command-shortcut"
			className={cn("ml-auto text-xs tracking-widest text-muted-foreground group-data-selected/command-item:text-accent-foreground relative", className)}
			{...props}
		/>
	);
}

export { Command, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandShortcut, CommandSeparator };
