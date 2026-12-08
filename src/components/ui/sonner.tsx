"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import * as React from "react";

function Toaster({ ...props }: ToasterProps) {
	return (
		<Sonner
			className="toaster group"
			style={
				{
					"--normal-bg": "var(--glass-fill-strong)",
					"--normal-text": "var(--popover-foreground)",
					"--normal-border": "rgb(0 0 0 / 0.08)",
				} as React.CSSProperties
			}
			toastOptions={{ className: "glass-bar !shadow-[var(--glass-edge),var(--glass-shadow)]" }}
			{...props}
		/>
	);
}

export { Toaster };
