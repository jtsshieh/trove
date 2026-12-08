"use client";

import { KeyRound, MoreHorizontal, Trash, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useState, useTransition } from "react";
import { toast } from "sonner";

import { HeaderActions, HeaderMeta, PageTitle } from "@/components/app-shell/header-slots";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api/errors";

import { UserRole } from "@/generated/prisma/enums";
import type { AdminUserDTO } from "@/lib/domains/admin/users";

import * as api from "./_data/api";

export function UsersManager({ users, currentUserId }: { users: AdminUserDTO[]; currentUserId: string }) {
	const router = useRouter();
	const [pending, startTransition] = useTransition();
	const [resetTarget, setResetTarget] = useState<AdminUserDTO | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<AdminUserDTO | null>(null);

	const run = (fn: () => Promise<unknown>, ok?: string) =>
		startTransition(async () => {
			try {
				await fn();
				if (ok) toast.success(ok);
				router.refresh();
			} catch (e) {
				toast.error(e instanceof ApiError ? e.message : "Something went wrong");
			}
		});

	return (
		<>
			<PageTitle>Users</PageTitle>
			<HeaderMeta>
				{users.length} {users.length === 1 ? "user" : "users"}
			</HeaderMeta>
			<HeaderActions>
				<CreateUserDialog pending={pending} onCreate={(input) => run(() => api.createUser(input), "User added")} />
			</HeaderActions>
			<ul className="card-surface flex flex-col overflow-hidden rounded-[16px] p-1.5">
				{users.map((u, index) => {
					const isSelf = u.id === currentUserId;
					const isAdminRole = u.role === UserRole.ADMIN;
					return (
						<li
							key={u.id}
							className="animate-rise flex items-center justify-between gap-3 rounded-[11px] px-2.5 py-2 transition-colors hover:bg-accent/60"
							style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}
						>
							<div className="flex min-w-0 items-center gap-3">
								<span
									aria-hidden
									className="app-glyph text-brand-ink text-label inline-flex size-9 shrink-0 items-center justify-center rounded-full font-semibold uppercase"
								>
									{u.username.slice(0, 2)}
								</span>
								<div className="flex min-w-0 items-baseline gap-2">
									<span className="text-body truncate font-medium">{u.username}</span>
									{isSelf && <span className="text-meta text-muted-foreground shrink-0">you</span>}
								</div>
							</div>
							<div className="flex shrink-0 items-center gap-1.5">
								{isSelf ? (
									<span className="bg-brand/10 text-brand-ink text-label rounded-full px-2.5 py-1">{isAdminRole ? "Admin" : "User"}</span>
								) : (
									<Segmented<UserRole>
										label={`Role for ${u.username}`}
										value={u.role}
										onValueChange={(role) => role !== u.role && !pending && run(() => api.setUserRole(u.id, role), "Role updated")}
										className="h-7 [&_button]:px-2"
										options={[
											{ value: UserRole.USER, label: "User" },
											{ value: UserRole.ADMIN, label: "Admin" },
										]}
									/>
								)}
								<DropdownMenu>
									<DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`More for ${u.username}`} />}>
										<MoreHorizontal />
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end">
										<DropdownMenuItem onClick={() => setResetTarget(u)}>
											<KeyRound /> Reset password
										</DropdownMenuItem>
										<DropdownMenuSeparator />
										<DropdownMenuItem variant="destructive" disabled={isSelf} onClick={() => setDeleteTarget(u)}>
											<Trash /> Delete
										</DropdownMenuItem>
									</DropdownMenuContent>
								</DropdownMenu>
							</div>
						</li>
					);
				})}
			</ul>

			<ResetPasswordDialog
				target={resetTarget}
				pending={pending}
				onOpenChange={(open) => !open && setResetTarget(null)}
				onReset={(pw) => {
					if (resetTarget) run(() => api.resetUserPassword(resetTarget.id, pw), "Password reset");
					setResetTarget(null);
				}}
			/>
			<DeleteUserDialog
				target={deleteTarget}
				onOpenChange={(open) => !open && setDeleteTarget(null)}
				onDelete={() => {
					if (deleteTarget) run(() => api.deleteUser(deleteTarget.id), "User deleted");
					setDeleteTarget(null);
				}}
			/>
		</>
	);
}

function CreateUserDialog({ pending, onCreate }: { pending: boolean; onCreate: (input: { username: string; password: string; role: UserRole }) => void }) {
	const [open, setOpen] = useState(false);
	const [username, setUsername] = useState("");
	const [password, setPassword] = useState("");
	const [role, setRole] = useState<UserRole>(UserRole.USER);

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button />}>
				<UserPlus />
				Add user
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Add user</DialogTitle>
					<DialogDescription>They can change the password after signing in.</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-3">
					<div className="flex flex-col gap-2">
						<Label htmlFor="new-username">Username</Label>
						<Input id="new-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
					</div>
					<div className="flex flex-col gap-2">
						<Label htmlFor="new-password">Initial password</Label>
						<Input
							id="new-password"
							type="password"
							placeholder="At least 8 characters"
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							autoComplete="new-password"
						/>
					</div>
					<div className="flex flex-col gap-2">
						<Label>Role</Label>
						<Segmented<UserRole>
							label="Role"
							value={role}
							onValueChange={setRole}
							options={[
								{ value: UserRole.USER, label: "User" },
								{ value: UserRole.ADMIN, label: "Admin" },
							]}
						/>
					</div>
				</div>
				<DialogFooter>
					<Button
						loading={pending}
						disabled={!username.trim() || password.length < 8}
						onClick={() => {
							onCreate({ username: username.trim(), password, role });
							setOpen(false);
							setUsername("");
							setPassword("");
							setRole(UserRole.USER);
						}}
					>
						Add user
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function ResetPasswordDialog({
	target,
	pending,
	onReset,
	onOpenChange,
}: {
	target: AdminUserDTO | null;
	pending: boolean;
	onReset: (password: string) => void;
	onOpenChange: (open: boolean) => void;
}) {
	const [password, setPassword] = useState("");
	return (
		<Dialog
			open={!!target}
			onOpenChange={(open) => {
				onOpenChange(open);
				if (!open) setPassword("");
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Reset password for {target?.username}</DialogTitle>
				</DialogHeader>
				<div className="flex flex-col gap-2">
					<Label htmlFor="reset-password">New password</Label>
					<Input
						id="reset-password"
						type="password"
						placeholder="At least 8 characters"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						autoComplete="new-password"
					/>
				</div>
				<DialogFooter>
					<Button loading={pending} disabled={password.length < 8} onClick={() => onReset(password)}>
						Reset password
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function DeleteUserDialog({ target, onDelete, onOpenChange }: { target: AdminUserDTO | null; onDelete: () => void; onOpenChange: (open: boolean) => void }) {
	return (
		<Dialog open={!!target} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Delete {target?.username}?</DialogTitle>
					<DialogDescription>Their account and everything in it are deleted. This can’t be undone.</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button variant="secondary" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button variant="destructive" onClick={onDelete}>
						Delete
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
