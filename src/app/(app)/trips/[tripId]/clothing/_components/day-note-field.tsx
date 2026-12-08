"use client";

import { NotePencil } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { useUpsertTripDayNote } from "../_data/mutations";

/** The day header's quiet "add a note" icon. The note itself is DayNote, below it. */
export function AddNoteButton({ onClick, className }: { onClick: () => void; className?: string }) {
	return (
		<Button size="icon-xs" variant="ghost" aria-label="Add a note" title="Add a note" onClick={onClick} className={cn("text-muted-foreground", className)}>
			<NotePencil weight="bold" />
		</Button>
	);
}

/**
 * A day's note, inline and modal-free: the note reads as a line of text (click it to
 * edit) and becomes an auto-sizing textarea while editing; blur or Enter saves, an
 * empty note clears it. With no note and not editing, it renders nothing — the
 * header's AddNoteButton opens it.
 */
export function DayNote({
	tripId,
	day,
	note,
	editing,
	onEditingChange,
}: {
	tripId: string;
	day: Date;
	note: string;
	editing: boolean;
	onEditingChange: (editing: boolean) => void;
}) {
	const [value, setValue] = useState(note);
	const upsertNote = useUpsertTripDayNote(tripId);
	const ref = useRef<HTMLTextAreaElement>(null);

	const [prevNote, setPrevNote] = useState(note);
	if (note !== prevNote) {
		setPrevNote(note);
		setValue(note);
	}

	useEffect(() => {
		if (editing) ref.current?.focus();
	}, [editing]);

	function commit() {
		onEditingChange(false);
		const next = value.trim();
		if (next === note.trim()) return;
		void upsertNote.mutateAsync({ day, note: next });
	}

	if (editing) {
		return (
			<textarea
				ref={ref}
				value={value}
				onChange={(e) => setValue(e.target.value)}
				onBlur={commit}
				onPointerDown={(e) => e.stopPropagation()}
				onKeyDown={(e) => {
					if (e.key === "Enter" && !e.shiftKey) {
						e.preventDefault();
						commit();
					}
					if (e.key === "Escape") {
						setValue(note);
						onEditingChange(false);
					}
				}}
				rows={1}
				placeholder="Add a note…"
				className="recessed-focus text-meta animate-rise field-sizing-content w-full resize-none rounded-lg px-2 py-1.5 outline-none [animation-duration:200ms]"
			/>
		);
	}

	if (!note) return null;

	return (
		<button
			type="button"
			onClick={() => onEditingChange(true)}
			className="text-meta text-foreground/80 hover:bg-accent focus-visible:bg-accent flex w-full items-start gap-1.5 rounded-lg px-2 py-1 text-left outline-none transition-colors duration-(--dur-fast)"
		>
			<NotePencil className="text-brand mt-0.5 size-3.5 shrink-0" weight="bold" />
			<span className="line-clamp-3">{note}</span>
		</button>
	);
}
