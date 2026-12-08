import { BatteryCharging, Cable, Cpu, Plug, type LucideIcon } from "lucide-react";

import { ElectronicKind } from "@/generated/prisma/enums";

/** Each kind's heading and the icon that stands in for a missing photo. */
export const KIND_META: Record<ElectronicKind, { plural: string; icon: LucideIcon }> = {
	[ElectronicKind.Device]: { plural: "Devices", icon: Cpu },
	[ElectronicKind.Cable]: { plural: "Cables", icon: Cable },
	[ElectronicKind.PowerBank]: { plural: "Power banks", icon: BatteryCharging },
	[ElectronicKind.Accessory]: { plural: "Accessories", icon: Plug },
};
