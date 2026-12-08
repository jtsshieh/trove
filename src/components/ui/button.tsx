import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
	"group/button inline-flex shrink-0 items-center justify-center rounded-(--control-radius) text-[13px] font-medium tracking-[-0.006em] whitespace-nowrap transition-[color,background,box-shadow,transform,filter] duration-[var(--dur-fast)] ease-[var(--ease-out)] outline-none select-none focus-visible:shadow-[var(--focus-ring)] active:not-aria-[haspopup]:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 aria-invalid:shadow-[0_0_0_1px_var(--destructive)] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				// The main action: filled with the app's accent.
				default:
					"raised-accent font-semibold text-primary-foreground hover:brightness-[1.06] active:brightness-95 focus-visible:shadow-[inset_0_1px_0_rgb(255_255_255/0.24),0_0_0_0.5px_var(--primary),var(--focus-ring)]",
				brand:
					"raised-accent font-semibold text-primary-foreground hover:brightness-[1.06] active:brightness-95 focus-visible:shadow-[inset_0_1px_0_rgb(255_255_255/0.24),0_0_0_0.5px_var(--primary),var(--focus-ring)]",
				// Everything else you press: a raised white button.
				outline:
					"raised text-foreground hover:shadow-(--shadow-raised-hover) active:shadow-(--shadow-pressed) aria-expanded:shadow-(--shadow-pressed) aria-expanded:bg-none aria-expanded:bg-(--fill-recessed) focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)]",
				secondary: "bg-(--fill-recessed) text-foreground hover:bg-(--fill-recessed-hover) aria-expanded:bg-(--fill-recessed-hover)",
				// Quiet: toolbars and rows, no surface until hovered.
				ghost: "text-foreground/80 hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground",
				destructive:
					"bg-destructive/[0.09] text-destructive hover:bg-destructive/[0.15] focus-visible:shadow-[0_0_0_3.5px_color-mix(in_oklch,var(--destructive)_22%,transparent)]",
				link: "text-primary underline-offset-4 hover:underline active:scale-100",
			},
			size: {
				default: "h-8 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
				xs: "h-6 gap-1 rounded-[7px] px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
				sm: "h-7 gap-1 rounded-[8px] px-2.5 text-[12.5px] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
				lg: "h-9 gap-1.5 rounded-[10px] px-3.5 text-sm has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
				icon: "size-8",
				"icon-xs": "size-6 rounded-[7px] [&_svg:not([class*='size-'])]:size-3",
				"icon-sm": "size-7 rounded-[8px] [&_svg:not([class*='size-'])]:size-3.5",
				"icon-lg": "size-9 rounded-[10px]",
				flexible: "",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

function Button({
	className,
	variant = "default",
	size = "default",
	loading = false,
	disabled,
	children,
	...props
}: ButtonPrimitive.Props &
	VariantProps<typeof buttonVariants> & {
		loading?: boolean;
	}) {
	return (
		<ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant, size, className }))} disabled={loading || disabled} {...props}>
			{loading && <LoaderCircle className="size-4 animate-spin" />}
			{children}
		</ButtonPrimitive>
	);
}

export { Button, buttonVariants };
