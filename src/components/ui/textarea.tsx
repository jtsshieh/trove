import * as React from "react";

import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
	// Same controlled-value guard as Input (see input.tsx).
	const valueOverride = "value" in props ? { value: props.value ?? "" } : {};
	return (
		<textarea
			data-slot="textarea"
			className={cn(
				"recessed flex field-sizing-content min-h-16 w-full rounded-(--control-radius) px-2.5 py-2 text-base transition-[background,box-shadow] duration-[var(--dur-fast)] outline-none placeholder:text-muted-foreground/80 hover:bg-(--fill-recessed-hover) focus-visible:recessed-focus disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:shadow-[0_0_0_1px_var(--destructive),0_0_0_3.5px_color-mix(in_oklch,var(--destructive)_18%,transparent)] md:text-[13px]",
				className,
			)}
			{...props}
			{...valueOverride}
		/>
	);
}

export { Textarea };
