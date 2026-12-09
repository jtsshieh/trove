"use client";

import type { Document } from "@/generated/prisma/client";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { DragAnnouncer, DragBoard, DropZone, Sortable } from "@/components/dnd";
import { HeaderMeta } from "@/components/app-shell/header-slots";
import { PlaceBadge } from "@/components/places/place-filter";
import { useItemFilters, type FilterField } from "@/components/filter-menu";
import { Button } from "@/components/ui/button";
import { acceptSameZone } from "@/lib/dnd/accept";
import { rankForNeighbors, sortByRank } from "@/lib/dnd/lexorank";
import { useDragBoard, type SortableDrop } from "@/lib/dnd/use-drag-board";
import { encodeZone, type Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";

import { reorderDocument } from "./_data/api";
import { useCreateDocument } from "./_data/mutations";
import { documentsKeys } from "./_data/queries";
import { DeleteDocumentDialog, EditDocumentDialog } from "./document-dialogs";

interface DocumentsListProps {
	documents: Document[];
}

/** All documents live in one ordered zone scoped to the user's list. */
const DOCUMENTS_ZONE: Zone = { kind: "documents", ownerId: "documents" };

/** The single controlled group; array order = display order (lexorank). */
function buildGroups(documents: Document[]): Record<string, Document[]> {
	return {
		[encodeZone(DOCUMENTS_ZONE)]: sortByRank(documents, (d) => d.order),
	};
}

/** Documents have nothing but a place to filter by. */
const DOCUMENT_FILTERS: FilterField<Document>[] = [];

export function DocumentsList({ documents }: DocumentsListProps) {
	const queryClient = useQueryClient();
	const { visible, control, archivedView } = useItemFilters(documents, DOCUMENT_FILTERS, "mb-4");
	const invalidate = useCallback(() => queryClient.invalidateQueries({ queryKey: documentsKeys.all }), [queryClient]);

	// Reorder is the only persisted op (single zone, so a drop never crosses zones).
	// Compute the rank from the document's final neighbours, persist, then re-sync.
	const onSortableDrop = useCallback(
		(drop: SortableDrop<Document>) => {
			if (!drop.sameZone) return;
			const order = rankForNeighbors(drop.destItems, drop.index, (d) => d.order);
			// Dropped back in place — no rank change, so skip the write + toast.
			if (drop.destItems[drop.index]?.order === order) return;
			void (async () => {
				try {
					await reorderDocument(drop.id, order);
				} catch {
					toast.error("Could not reorder");
				} finally {
					await invalidate();
				}
			})();
		},
		[invalidate],
	);

	const { groups, props } = useDragBoard<Document>({
		groups: () => buildGroups(visible),
		deps: [visible],
		onSortableDrop,
	});

	const items = groups[encodeZone(DOCUMENTS_ZONE)] ?? [];
	const kept = documents.filter((d) => !d.archivedAt).length;

	return (
		<div className="flex w-full max-w-3xl flex-col gap-3">
			{kept > 0 && (
				<HeaderMeta>
					{kept} {kept === 1 ? "document" : "documents"}
				</HeaderMeta>
			)}
			{control}
			<div className="card-surface overflow-hidden rounded-[16px]">
				{items.length > 0 && (
					<DragBoard {...props}>
						<DragAnnouncer />
						<DropZone
							zone={DOCUMENTS_ZONE}
							accepts={acceptSameZone(DOCUMENTS_ZONE)}
							className="data-[drop-target]:bg-brand/[0.04] flex flex-col p-1.5 transition-colors duration-(--dur-fast)"
						>
							{items.map((document, index) => (
								<DocumentRow key={document.id} document={document} index={index} zone={DOCUMENTS_ZONE} />
							))}
						</DropZone>
					</DragBoard>
				)}
				{!archivedView && <QuickAdd first={items.length === 0} />}
			</div>
		</div>
	);
}

/** Type a name and press Return: the fastest way to add a document. */
function QuickAdd({ first }: { first: boolean }) {
	const create = useCreateDocument();
	const [name, setName] = useState("");
	// A form action, not onSubmit: React holds a Return pressed before hydration
	// and replays it, where a plain form would reload the page and drop the name.
	const submit = async () => {
		const trimmed = name.trim();
		if (!trimmed) return;
		try {
			await create.mutateAsync({ name: trimmed });
			setName("");
		} catch {
			// onError toast already shown.
		}
	};
	return (
		<form action={submit} className={cn("flex items-center gap-3 px-3 py-2.5", !first && "border-t border-black/[0.06]")}>
			<span className="text-brand grid size-9 shrink-0 place-content-center rounded-[10px] border border-dashed border-[color-mix(in_oklch,var(--brand)_40%,transparent)]">
				<Plus className="size-4" />
			</span>
			<input
				value={name}
				onChange={(event) => setName(event.target.value)}
				placeholder={first ? "Add your first document, e.g. Passport" : "Add a document"}
				aria-label="New document name"
				disabled={create.isPending}
				className="text-body placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none"
			/>
			{name.trim() && (
				<Button type="submit" size="sm" loading={create.isPending} className="animate-rise">
					Add
				</Button>
			)}
		</form>
	);
}

function DocumentRow({ document, index, zone }: { document: Document; index: number; zone: Zone }) {
	return (
		<Sortable id={document.id} index={index} type="document" zone={zone} accept={acceptSameZone(zone)}>
			{({ ref, handleRef, isDragging, isDropTarget }) => (
				<div
					ref={(node) => {
						ref(node);
						handleRef(node);
					}}
					data-testid="document-row"
					data-name={document.name}
					aria-label={`Drag ${document.name}`}
					className="animate-rise cursor-grab select-none active:cursor-grabbing"
					style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}
				>
					<div
						className={cn(
							"group/document flex items-center gap-3 rounded-[11px] px-1.5 py-1.5 transition-[background,opacity] duration-(--dur-fast) hover:bg-accent/70",
							isDragging && "drag-lift",
							isDropTarget && "bg-accent",
						)}
					>
						<span aria-hidden className="app-glyph text-brand inline-flex size-9 shrink-0 items-center justify-center rounded-[10px]">
							<FileText className="size-4.5" strokeWidth={1.9} />
						</span>
						<span className="text-body min-w-0 flex-1 truncate font-medium">{document.name}</span>
						<PlaceBadge itemId={document.id} />
						<div
							className="flex shrink-0 items-center transition-opacity duration-(--dur-fast) sm:opacity-0 sm:group-hover/document:opacity-100 sm:has-[:focus-visible]:opacity-100 sm:has-[[aria-expanded=true]]:opacity-100"
							onPointerDown={(e) => e.stopPropagation()}
						>
							<EditDocumentDialog document={document} />
							<DeleteDocumentDialog document={document} />
						</div>
					</div>
				</div>
			)}
		</Sortable>
	);
}
