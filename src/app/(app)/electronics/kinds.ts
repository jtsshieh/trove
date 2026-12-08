import { BatteryCharging, Cable, Cpu, House, Plug, PlugZap, type LucideIcon } from "lucide-react";

import { ElectronicKind } from "@/generated/prisma/enums";

/** Each kind's name, heading and the icon that stands in for a missing photo. */
export const KIND_META: Record<ElectronicKind, { label: string; plural: string; icon: LucideIcon }> = {
	[ElectronicKind.Device]: { label: "Device", plural: "Devices", icon: Cpu },
	[ElectronicKind.Charger]: { label: "Charger", plural: "Chargers", icon: PlugZap },
	[ElectronicKind.Cable]: { label: "Cable", plural: "Cables", icon: Cable },
	[ElectronicKind.PowerBank]: { label: "Power bank", plural: "Power banks", icon: BatteryCharging },
	[ElectronicKind.SmartHome]: { label: "Smart home", plural: "Smart home", icon: House },
	[ElectronicKind.Accessory]: { label: "Accessory", plural: "Accessories", icon: Plug },
};

/** The connectors offered for ports and cable ends; any other can be typed. */
export const CONNECTORS = [
	"USB-C",
	"USB-A",
	"Lightning",
	"MagSafe",
	"MagSafe 3",
	"Micro-USB",
	"Apple Watch",
	"Qi",
	"AC",
	"HDMI",
	"DisplayPort",
	"Ethernet",
	"3.5 mm",
];
