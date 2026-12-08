"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Tags, Trash } from "lucide-react";
import { FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { BathroomType } from "@/generated/prisma/client";

import { useCreateBathroomType, useDeleteBathroomType } from "./_data/mutations";
import { bathroomTypesQueryOptions } from "./_data/queries";

/**
 * Manage the user's per-user bathroom type catalog. Mirrors the brands manager:
 * add a type, remove a type (the server blocks removing one still in use → 409,
 * surfaced as a toast by the mutation hook).
 */
export function BathroomTypeManagerDialog() {
	const [open, setOpen] = useState(false);
	const { data: types } = useQuery(bathroomTypesQueryOptions);
	const createType = useCreateBathroomType();
	const deleteType = useDeleteBathroomType();
	const [name, setName] = useState("");

	const onAdd = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) return;
		try {
			await createType.mutateAsync({ name: trimmed });
			setName("");
		} catch {
			// onError toast already shown.
		}
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button variant="outline" size="icon" aria-label="Product types" title="Product types" />}>
				<Tags />
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Product types</DialogTitle>
					<DialogDescription>A type still in use can’t be removed.</DialogDescription>
				</DialogHeader>
				<form onSubmit={onAdd} className="flex items-end gap-2">
					<div className="flex flex-1 flex-col gap-1">
						<Label className="sr-only">New type</Label>
						<Input value={name} onChange={(event) => setName(event.target.value)} placeholder="New type, e.g. Conditioner" />
					</div>
					<Button type="submit" loading={createType.isPending} disabled={!name.trim()}>
						<Plus /> Add
					</Button>
				</form>
				<div className="-mx-1 flex max-h-72 flex-col overflow-y-auto">
					{(types ?? []).map((type) => (
						<TypeRow key={type.id} type={type} onDelete={(value) => deleteType.mutate(value)} busy={deleteType.isPending} />
					))}
					{types && types.length === 0 && <p className="text-body text-muted-foreground px-1">No types yet.</p>}
				</div>
				<DialogFooter>
					<Button variant="secondary" onClick={() => setOpen(false)}>
						Done
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function TypeRow({ type, onDelete, busy }: { type: BathroomType; onDelete: (name: string) => void; busy: boolean }) {
	return (
		<div className="group/type flex items-center justify-between gap-2 rounded-[9px] py-1 pr-1 pl-2.5 transition-colors hover:bg-accent">
			<span className="text-body truncate">{type.name}</span>
			<Button
				size="icon-sm"
				variant="ghost"
				className="hover:text-destructive hover:bg-destructive/10"
				disabled={busy}
				onClick={() => onDelete(type.name)}
				aria-label={`Delete ${type.name}`}
			>
				<Trash />
			</Button>
		</div>
	);
}
