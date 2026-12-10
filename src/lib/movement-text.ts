import type { Movement } from "@/generated/prisma/client";
import { MovementKind } from "@/generated/prisma/enums";

/**
 * Names a log line needs that the row only points at: its host (what it was attached
 * to, or carried along with), the attached things a host's change took along, and,
 * for one item's own history, which item is reading it.
 */
export interface MovementNames {
	host?: string | null;
	item?: string | null;
	carried?: string[];
	/** Read in this item's history: a host reads "Case attached", not "Attached to itself". */
	viewer?: string | null;
}

/** A log line in words: "Moved 2 from Home to Dorm", "Checked out to Trip to Tokyo". */
export function describeMovement(m: Movement, names: MovementNames = {}): string {
	const n = m.quantity > 1 ? `${m.quantity} ` : "";
	const to = m.toLabel ?? "a place";
	const host = names.host ?? "something no longer kept";
	const asHost = !!names.viewer && m.hostId === names.viewer && m.itemId !== names.viewer;
	// A row carried along by its host reads as the host's change, "with" the host.
	const withHost = m.withId && !asHost ? ` with ${host}` : "";
	switch (m.kind) {
		case MovementKind.Initial:
			return n ? `Started with ${n}at ${to}` : `Started at ${to}`;
		case MovementKind.Move:
			return `Moved ${n}from ${m.fromLabel ?? "somewhere"} to ${to}${withHost}`;
		case MovementKind.CheckOut:
			return `Checked out ${n}to ${m.toLabel ?? "someone"}${withHost}`;
		case MovementKind.CheckIn:
			return `Checked in ${n}from ${m.fromLabel ?? "out"} to ${to}${withHost}`;
		case MovementKind.UsedUp:
			return `Used up ${n}`.trim() + withHost;
		case MovementKind.Missing:
			return `Went missing ${n}`.trim() + withHost;
		case MovementKind.Found:
			return `Found ${n}at ${to}`;
		case MovementKind.Attached:
			return asHost ? `${names.item ?? "Something"} attached` : `Attached to ${host}`;
		case MovementKind.Detached:
			return asHost ? `${names.item ?? "Something"} detached, to ${to}` : `Detached from ${host}, to ${to}`;
		case MovementKind.Counted:
			return `Counted at ${to}: ${m.fromQuantity ?? 0} → ${m.toQuantity ?? m.quantity}`;
	}
}

/** What a host's change took along: "with Desktop, Under Desk Cable Tray". */
export const carriedNote = (names: string[]) => (names.length ? `with ${names.join(", ")}` : null);
