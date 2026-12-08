import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
	// Keep controlled inputs controlled for their whole lifetime: a form field can
	// spread a `value` key that starts `undefined`, which otherwise flips the
	// field uncontrolled→controlled on first edit (a React warning). Coerce a
	// present-but-undefined value to ''. Inputs with no `value` key stay
	// uncontrolled (defaultValue-driven) and are untouched.
	const valueOverride = "value" in props ? { value: props.value ?? "" } : {};
	return (
		<InputPrimitive
			type={type}
			data-slot="input"
			className={cn(
				"recessed h-8 w-full min-w-0 rounded-(--control-radius) px-2.5 py-1 text-base transition-[background,box-shadow] duration-[var(--dur-fast)] outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground/80 hover:bg-(--fill-recessed-hover) focus-visible:recessed-focus disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:shadow-[0_0_0_1px_var(--destructive),0_0_0_3.5px_color-mix(in_oklch,var(--destructive)_18%,transparent)] md:text-[13px]",
				className,
			)}
			{...props}
			{...valueOverride}
		/>
	);
}

export { Input };
