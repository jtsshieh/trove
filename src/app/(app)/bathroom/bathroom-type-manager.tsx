"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Tags, Trash } from "lucide-react";
import { FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { BathroomType } from "@/generated/prisma/client";
import { BathroomCategory } from "@/generated/prisma/enums";

import { useCreateBathroomType, useDeleteBathroomType, useEditBathroomType } from "./_data/mutations";
import { bathroomTypesQueryOptions } from "./_data/queries";
import { CATEGORIES, CATEGORY_META, type BathroomTab } from "./categories";

const CATEGORY_ITEMS = CATEGORIES.map((c) => ({ value: c, label: CATEGORY_META[c].name }));

/**
 * Manage the user's per-user bathroom type catalog. Mirrors the brands manager:
 * add a type, file it under a category (its catalog tab), remove a type (the
 * server blocks removing one still in use → 409, surfaced as a toast by the
 * mutation hook). A new type starts in the category of the tab it's added from.
 */
export function BathroomTypeManagerDialog({ tab }: { tab: BathroomTab }) {
	const [open, setOpen] = useState(false);
	const { data: types } = useQuery(bathroomTypesQueryOptions);
	const createType = useCreateBathroomType();
	const editType = useEditBathroomType();
	const deleteType = useDeleteBathroomType();
	const [name, setName] = useState("");
	const [category, setCategory] = useState<BathroomCategory>(tab ?? BathroomCategory.Other);

	const onAdd = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) return;
		try {
			await createType.mutateAsync({ name: trimmed, category });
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
					<DialogDescription>Each type’s category is the tab its products show on. A type still in use can’t be removed.</DialogDescription>
				</DialogHeader>
				<form onSubmit={onAdd} className="flex items-end gap-2">
					<div className="flex min-w-0 flex-1 flex-col gap-1">
						<Label className="sr-only">New type</Label>
						<Input value={name} onChange={(event) => setName(event.target.value)} placeholder="New type" />
					</div>
					<CategorySelect label="New type’s category" value={category} onChange={setCategory} />
					<Button type="submit" loading={createType.isPending} disabled={!name.trim()}>
						<Plus /> Add
					</Button>
				</form>
				<div className="-mx-1 flex max-h-72 flex-col overflow-y-auto">
					{(types ?? []).map((type) => (
						<TypeRow
							key={type.id}
							type={type}
							onCategory={(value) => editType.mutate({ name: type.name, input: { category: value } })}
							onDelete={(value) => deleteType.mutate(value)}
							busy={deleteType.isPending}
						/>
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

function TypeRow({
	type,
	onCategory,
	onDelete,
	busy,
}: {
	type: BathroomType;
	onCategory: (category: BathroomCategory) => void;
	onDelete: (name: string) => void;
	busy: boolean;
}) {
	return (
		<div className="group/type flex items-center gap-2 rounded-[9px] py-1 pr-1 pl-2.5 transition-colors hover:bg-accent">
			<span className="text-body min-w-0 flex-1 truncate">{type.name}</span>
			<CategorySelect label={`${type.name} category`} value={type.category} onChange={onCategory} size="sm" />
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

function CategorySelect({
	label,
	value,
	onChange,
	size,
}: {
	label: string;
	value: BathroomCategory;
	onChange: (category: BathroomCategory) => void;
	size?: "sm";
}) {
	return (
		<Select value={value} onValueChange={(v) => v && onChange(v)} items={CATEGORY_ITEMS}>
			<SelectTrigger aria-label={label} size={size} className="w-32 shrink-0">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{CATEGORY_ITEMS.map((item) => (
					<SelectItem key={item.value} value={item.value}>
						{item.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
