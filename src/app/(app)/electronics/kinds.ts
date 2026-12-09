import {
	AirVent,
	BatteryCharging,
	Blinds,
	Cable,
	Cog,
	Cpu,
	EthernetPort,
	HardDrive,
	Network,
	Headphones,
	House,
	Laptop,
	Lightbulb,
	LockKeyhole,
	Monitor,
	Plug,
	PlugZap,
	Printer,
	Radar,
	Router,
	Shield,
	ShieldCheck,
	Smartphone,
	Speaker,
	Tablet,
	Thermometer,
	Tv,
	Watch,
	Wifi,
	type LucideIcon,
} from "lucide-react";

import { DeviceType, ElectronicKind, PrinterTech } from "@/generated/prisma/enums";

/** Each kind's name, heading and the icon that stands in for a missing photo. */
export const KIND_META: Record<ElectronicKind, { label: string; plural: string; icon: LucideIcon }> = {
	[ElectronicKind.Device]: { label: "Device", plural: "Devices", icon: Cpu },
	[ElectronicKind.Charger]: { label: "Charger", plural: "Chargers", icon: PlugZap },
	[ElectronicKind.Cable]: { label: "Cable", plural: "Cables", icon: Cable },
	[ElectronicKind.PowerBank]: { label: "Power bank", plural: "Power banks", icon: BatteryCharging },
	[ElectronicKind.SmartHome]: { label: "Smart home", plural: "Smart home", icon: House },
	[ElectronicKind.Network]: { label: "Network", plural: "Network", icon: Network },
	[ElectronicKind.Part]: { label: "Part", plural: "Parts", icon: Cog },
	[ElectronicKind.Accessory]: { label: "Accessory", plural: "Accessories", icon: Plug },
	[ElectronicKind.Case]: { label: "Case", plural: "Cases", icon: Shield },
	[ElectronicKind.ScreenProtector]: { label: "Screen protector", plural: "Screen protectors", icon: ShieldCheck },
};

/** Cases and screen protectors: kept on their own tab, each linked to the device it fits. */
export const PROTECTION_KINDS: readonly ElectronicKind[] = [ElectronicKind.Case, ElectronicKind.ScreenProtector];
export const isProtection = (kind: ElectronicKind) => PROTECTION_KINDS.includes(kind);

/** Each device type's name, heading and the icon that stands in for a missing photo. */
export const DEVICE_TYPE_META: Record<DeviceType, { label: string; plural: string; icon: LucideIcon }> = {
	[DeviceType.Phone]: { label: "Phone", plural: "Phones", icon: Smartphone },
	[DeviceType.Tablet]: { label: "Tablet", plural: "Tablets", icon: Tablet },
	[DeviceType.Laptop]: { label: "Laptop", plural: "Laptops", icon: Laptop },
	[DeviceType.Desktop]: { label: "Desktop", plural: "Desktops", icon: Monitor },
	[DeviceType.Watch]: { label: "Watch", plural: "Watches", icon: Watch },
	[DeviceType.Headphones]: { label: "Headphones", plural: "Headphones", icon: Headphones },
	[DeviceType.Streaming]: { label: "Streaming", plural: "Streaming", icon: Tv },
	[DeviceType.Printer]: { label: "Printer", plural: "Printers", icon: Printer },
	[DeviceType.Light]: { label: "Light", plural: "Lights", icon: Lightbulb },
	[DeviceType.Hub]: { label: "Hub", plural: "Hubs", icon: Router },
	[DeviceType.Speaker]: { label: "Speaker", plural: "Speakers", icon: Speaker },
	[DeviceType.Sensor]: { label: "Sensor", plural: "Sensors", icon: Radar },
	[DeviceType.Lock]: { label: "Lock", plural: "Locks", icon: LockKeyhole },
	[DeviceType.Thermostat]: { label: "Thermostat", plural: "Thermostats", icon: Thermometer },
	[DeviceType.Purifier]: { label: "Air purifier", plural: "Air purifiers", icon: AirVent },
	[DeviceType.Shades]: { label: "Shades", plural: "Shades", icon: Blinds },
	[DeviceType.Router]: { label: "Router", plural: "Wi-Fi", icon: Wifi },
	[DeviceType.Switch]: { label: "Switch", plural: "Switches", icon: EthernetPort },
	[DeviceType.Storage]: { label: "Network storage", plural: "Storage", icon: HardDrive },
	[DeviceType.Other]: { label: "Other", plural: "Other", icon: Cpu },
};

/** The device types each kind offers; kinds missing here have none. */
export const KIND_DEVICE_TYPES: Partial<Record<ElectronicKind, DeviceType[]>> = {
	[ElectronicKind.Device]: [
		DeviceType.Phone,
		DeviceType.Tablet,
		DeviceType.Laptop,
		DeviceType.Desktop,
		DeviceType.Watch,
		DeviceType.Headphones,
		DeviceType.Streaming,
		DeviceType.Printer,
		DeviceType.Other,
	],
	[ElectronicKind.SmartHome]: [
		DeviceType.Light,
		DeviceType.Hub,
		DeviceType.Speaker,
		DeviceType.Sensor,
		DeviceType.Lock,
		DeviceType.Thermostat,
		DeviceType.Purifier,
		DeviceType.Shades,
		DeviceType.Other,
	],
	[ElectronicKind.Network]: [DeviceType.Router, DeviceType.Switch, DeviceType.Storage, DeviceType.Other],
};

/** Parts live inside their device: never a section of their own. */
export const isPart = (kind: ElectronicKind) => kind === ElectronicKind.Part;

/**
 * Electronics' tabs. Devices, smart home and network each split into sections
 * by device type (Phones, Tablets…); charging gear, accessories and protection
 * split by kind. Parts show inside the device they belong to.
 */
export const ELECTRONICS_TABS = [
	{ slug: "", name: "Devices", icon: Smartphone, kinds: [ElectronicKind.Device], byType: true },
	{ slug: "smart-home", name: "Smart home", icon: House, kinds: [ElectronicKind.SmartHome], byType: true },
	{ slug: "network", name: "Network", icon: Network, kinds: [ElectronicKind.Network], byType: true },
	{ slug: "charging", name: "Charging", icon: PlugZap, kinds: [ElectronicKind.Charger, ElectronicKind.Cable, ElectronicKind.PowerBank], byType: false },
	{ slug: "accessories", name: "Accessories", icon: Plug, kinds: [ElectronicKind.Accessory], byType: false },
	{ slug: "protection", name: "Cases & protection", icon: Shield, kinds: [ElectronicKind.Case, ElectronicKind.ScreenProtector], byType: false },
] as const satisfies readonly { slug: string; name: string; icon: LucideIcon; kinds: readonly ElectronicKind[]; byType: boolean }[];

export type ElectronicsTab = (typeof ELECTRONICS_TABS)[number];
export type ElectronicsTabSlug = ElectronicsTab["slug"];
export const electronicsTab = (slug: ElectronicsTabSlug): ElectronicsTab => ELECTRONICS_TABS.find((t) => t.slug === slug) ?? ELECTRONICS_TABS[0];

export const PRINT_TECH_LABEL: Record<PrinterTech, string> = {
	[PrinterTech.Inkjet]: "Inkjet",
	[PrinterTech.Laser]: "Laser",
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
