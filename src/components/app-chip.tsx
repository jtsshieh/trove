import Image from "next/image";

import type { AppDef } from "@/lib/apps";
import { cn } from "@/lib/utils";

/** The app's icon: its object on a tile in the app's accent, from the Open Box family. */
export function AppChip({ app, className }: { app: AppDef; className?: string }) {
	return <Image src={`/app-icons/${app.id}.svg`} alt="" width={48} height={48} draggable={false} className={cn("size-7 shrink-0 rounded-[29%]", className)} />;
}
