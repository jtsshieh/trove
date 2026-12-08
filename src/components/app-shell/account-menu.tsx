"use client";

import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React from "react";

import { signOut } from "@/app/(auth)/_data/api";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AccountMenu({ username }: { username: string }) {
	const router = useRouter();
	const handleSignOut = async () => {
		await signOut();
		router.push("/sign-in");
	};

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={<button type="button" aria-label="Account menu" className="rounded-full outline-none select-none focus-visible:shadow-[var(--focus-ring)]" />}
			>
				<Avatar className="size-7 after:border-0">
					<AvatarFallback className="bg-linear-to-b from-neutral-500 to-neutral-700 text-[12px] font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_0_0_0.5px_rgb(0_0_0/0.2)]">
						{username.slice(0, 1).toUpperCase()}
					</AvatarFallback>
				</Avatar>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuGroup>
					<DropdownMenuLabel className="text-foreground text-sm font-semibold">{username}</DropdownMenuLabel>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem className="flex gap-2" nativeButton={false} render={<Link href="/account" />}>
					<Settings />
					Settings
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive" className="flex gap-2" onClick={handleSignOut}>
					<LogOut />
					Sign out
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
