import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import { ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";

import { Providers } from "./providers";

import "./globals.css";

// One family for everything: Instrument Sans, a crisp grotesk with a little
// warmth, set tight at display sizes and open at text sizes.
const instrument = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument", axes: ["wdth"] });

export const metadata: Metadata = {
	title: "Trove",
	description: "Your home for everything you own and everywhere you take it.",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: ReactNode;
}>) {
	return (
		<html lang="en" className={`${instrument.variable} scroll-smooth`}>
			<body className="font-sans antialiased">
				<Providers>{children}</Providers>
				<Toaster />
			</body>
		</html>
	);
}
