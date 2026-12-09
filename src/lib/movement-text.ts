import type { Movement } from "@/generated/prisma/client";
import { HoldingState, MovementKind } from "@/generated/prisma/enums";

/** A log line in words: "Moved 2 from Home to Dorm", "Checked out to Trip to Tokyo". */
export function describeMovement(m: Movement): string {
	const n = m.quantity > 1 ? `${m.quantity} ` : "";
	const to = m.toLabel ?? "a place";
	switch (m.kind) {
		case MovementKind.Initial:
			return n ? `Started with ${n}at ${to}` : `Started at ${to}`;
		case MovementKind.Move:
			return `Moved ${n}from ${m.fromLabel ?? "somewhere"} to ${to}`;
		case MovementKind.StateChange:
			return `Put ${n}${m.toState === HoldingState.InUse ? "in use" : "away"} at ${to}`;
		case MovementKind.CheckOut:
			return `Checked out ${n}to ${m.toLabel ?? "someone"}`;
		case MovementKind.CheckIn:
			return `Checked in ${n}from ${m.fromLabel ?? "out"} to ${to}`;
		case MovementKind.UsedUp:
			return `Used up ${n}`.trim();
		case MovementKind.Missing:
			return `Went missing ${n}`.trim();
		case MovementKind.Found:
			return `Found ${n}at ${to}`;
	}
}
