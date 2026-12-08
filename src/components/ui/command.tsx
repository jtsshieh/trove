"use client";

import * as React from "react";
import { Command as CommandPrimitive, useCommandState } from "cmdk";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { GLIDE, INSTANT } from "@/lib/motion";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchIcon, CheckIcon } from "lucide-react";

/** One id per list, so its highlight can glide from item to item. */
const CommandIdContext = React.createContext("");

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
	return (
		<CommandIdContext value={React.useId()}>
			<CommandPrimitive data-slot="command" className={cn("flex size-full flex-col overflow-hidden text-popover-foreground", className)} {...props} />
		</CommandIdContext>
	);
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

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
	return (
		<CommandPrimitive.List
			data-slot="command-list"
			className={cn("max-h-72 scroll-py-1.5 overflow-x-hidden overflow-y-auto p-1.5 outline-none [scrollbar-width:thin]", className)}
			{...props}
		/>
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

/**
 * A row. The highlighted row is marked by one accent-tinted fill that glides
 * to whichever row the pointer or arrow keys land on; a ticked row's check
 * pops in.
 */
function CommandItem({ className, children, value, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) {
	const listId = React.use(CommandIdContext);
	const reduce = useReducedMotion();
	const highlighted = useCommandState((state) => value !== undefined && state.value === value);
	return (
		<CommandPrimitive.Item
			data-slot="command-item"
			value={value}
			className={cn(
				"group/command-item relative flex min-h-8 cursor-default items-center gap-2 rounded-[8px] px-2 py-1 text-[13.5px] outline-hidden select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-45 data-selected:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
				// Rows without a value can't be tracked for the gliding fill: they fill in place.
				value === undefined && "data-selected:bg-accent",
				className,
			)}
			{...props}
		>
			{highlighted && (
				<motion.span
					layoutId={`${listId}-highlight`}
					aria-hidden
					className="bg-accent absolute inset-0 rounded-[8px]"
					transition={reduce ? INSTANT : { ...GLIDE, stiffness: 700 }}
				/>
			)}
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
