"use client";

import { Layers, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { HeaderActions, HeaderMeta } from "@/components/app-shell/header-slots";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

import type { EssentialItemCatalog } from "../[tripId]/_data/essential-catalog";
import type { BoardBottle } from "../[tripId]/essentials/decant-picker";
import { resolveEssentialItem } from "../[tripId]/_data/essential-item";
import type { EssentialGroupWithItems } from "./_data/api";
import { DeleteTemplateDialog } from "./_components/delete-template-dialog";
import { KIND_ICON, KINDS } from "./_components/kinds";
import { TemplateCover } from "./_components/template-cover";
import { TemplateEditorDialog } from "./_components/template-editor-dialog";

/**
 * The templates library, laid out like Outfits: a grid of picture-forward cards
 * (tap to edit, ⋯ for more), New template in the header, and one editor dialog
 * for creating and editing.
 */
export function TemplatesBoard({
	templates,
	catalog,
	bottles,
}: {
	templates: EssentialGroupWithItems[];
	catalog: EssentialItemCatalog;
	bottles: BoardBottle[];
}) {
	const [editorOpen, setEditorOpen] = useState(false);
	const [editing, setEditing] = useState<EssentialGroupWithItems | null>(null);
	const [deleting, setDeleting] = useState<EssentialGroupWithItems | null>(null);

	function openCreate() {
		setEditing(null);
		setEditorOpen(true);
	}

	function openEdit(template: EssentialGroupWithItems) {
		setEditing(template);
		setEditorOpen(true);
	}

	return (
		<>
			<HeaderActions>
				<NewTemplateButton onClick={openCreate} />
			</HeaderActions>
			{templates.length > 0 && (
				<HeaderMeta>
					{templates.length} {templates.length === 1 ? "template" : "templates"}
				</HeaderMeta>
			)}
			{templates.length === 0 ? (
				<EmptyState
					icon={<Layers className="text-brand" />}
					title="No templates yet"
					description="Bundle the toiletries, chargers, documents and gear you always bring, then import them into any trip."
					action={
						<Button onClick={openCreate}>
							<Plus />
							New template
						</Button>
					}
					className="flex-1"
				/>
			) : (
				<div className="grid grid-cols-[repeat(auto-fill,minmax(min(170px,calc(50%-6px)),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
					{templates.map((template, index) => (
						<TemplateCard
							key={template.id}
							template={template}
							delay={Math.min(index, 12) * 30}
							onEdit={() => openEdit(template)}
							onDelete={() => setDeleting(template)}
						/>
					))}
				</div>
			)}

			<TemplateEditorDialog
				open={editorOpen}
				onOpenChange={setEditorOpen}
				template={editing ?? undefined}
				catalog={catalog}
				bottles={bottles}
				onDelete={(template) => setDeleting(template)}
			/>
			{deleting && <DeleteTemplateDialog open onOpenChange={(open) => !open && setDeleting(null)} onDeleted={() => setEditorOpen(false)} template={deleting} />}
		</>
	);
}

/** New template, in the header: an icon on phones, labeled from sm up. */
export function NewTemplateButton({ onClick }: { onClick?: () => void }) {
	return (
		<Button onClick={onClick} disabled={!onClick} aria-label="New template" className="max-sm:w-8 max-sm:px-0">
			<Plus />
			<span className="max-sm:sr-only">New template</span>
		</Button>
	);
}

/**
 * A template in the library. The card itself is the edit button; the ⋯ menu
 * (Edit, Delete) sits beside it rather than inside.
 */
function TemplateCard({ template, delay, onEdit, onDelete }: { template: EssentialGroupWithItems; delay: number; onEdit: () => void; onDelete: () => void }) {
	const items = template.items.map(resolveEssentialItem);
	const apps = KINDS.filter((k) => items.some((it) => it.kind === k.kind)).map((k) => k.label);

	return (
		<div className="group/template animate-rise relative" style={{ animationDelay: `${delay}ms` }} data-testid="template-card" data-name={template.name}>
			<button
				type="button"
				onClick={onEdit}
				aria-label={`Edit ${template.name}`}
				className={cn(
					"card-surface flex w-full cursor-pointer flex-col overflow-hidden rounded-xl text-left outline-none select-none",
					"hover-hover:hover:-translate-y-0.5 hover-hover:hover:shadow-(--shadow-card-hover) transition-[box-shadow,transform,opacity] duration-(--dur-fast) ease-(--ease-out) focus-visible:shadow-[var(--shadow-card),var(--focus-ring)] active:scale-[0.98]",
				)}
			>
				<TemplateCover
					items={items.map((it, i) => ({ id: template.items[i].id, imageKey: it.imageKey, icon: KIND_ICON[it.kind] }))}
					fallbackIcon={<Layers />}
					className="aspect-square w-full"
				/>
				<div className="flex flex-col gap-0.5 px-3 pt-2.5 pb-3">
					<span className="text-heading truncate">{template.name}</span>
					<span className="text-meta text-muted-foreground truncate">
						<span className="text-brand-ink font-medium tabular-nums">{items.length}</span> {items.length === 1 ? "item" : "items"}
						{apps.length > 0 && ` · ${apps.join(", ")}`}
					</span>
				</div>
			</button>

			<div className="hover-hover:opacity-0 hover-hover:group-hover/template:opacity-100 absolute top-2 right-2 transition-opacity duration-(--dur-fast) ease-(--ease-out) focus-within:opacity-100 has-data-[popup-open]:opacity-100">
				<DropdownMenu>
					<DropdownMenuTrigger render={<Button variant="outline" size="icon-sm" aria-label={`${template.name} actions`} />}>
						<MoreHorizontal />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuItem onClick={onEdit}>
							<Pencil />
							Edit
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem variant="destructive" onClick={onDelete}>
							<Trash2 />
							Delete
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
		</div>
	);
}
