import { Backpack, File, HandSoap, Plug } from "@phosphor-icons/react";
import type { ReactNode } from "react";

import { EssentialKind } from "@/generated/prisma/enums";

/** The apps a template draws from, in the order the editor lists them. */
export const KINDS: { kind: EssentialKind; label: string; icon: ReactNode }[] = [
	{ kind: EssentialKind.Bathroom, label: "Bathroom", icon: <HandSoap weight="bold" /> },
	{ kind: EssentialKind.Electronic, label: "Electronics", icon: <Plug weight="bold" /> },
	{ kind: EssentialKind.Document, label: "Documents", icon: <File weight="bold" /> },
	{ kind: EssentialKind.Gear, label: "Gear", icon: <Backpack weight="bold" /> },
];

export const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.kind, k.label])) as Record<EssentialKind, string>;
export const KIND_ICON = Object.fromEntries(KINDS.map((k) => [k.kind, k.icon])) as Record<EssentialKind, ReactNode>;
