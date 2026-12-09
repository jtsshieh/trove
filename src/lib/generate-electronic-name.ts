import type { Electronic, ElectronicPort } from "@/generated/prisma/client";
import { DeviceType, ElectronicKind } from "@/generated/prisma/enums";

type Named = Pick<Electronic, "brandName" | "line" | "name">;

/** An item's full name: brand, line, then what it is ("Anker PowerIQ 3.0 Dual USB-C Charger"). */
export function generateElectronicName({ brandName, line, name }: Named) {
	return [brandName, line, name].filter(Boolean).join(" ");
}

/** A whole number without trailing zeros, with thousands separators: 10000 → "10,000". */
const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** "2× USB-C, 1× USB-A". */
export function portsSummary(ports: readonly Pick<ElectronicPort, "connector" | "count">[]) {
	return ports.map((p) => `${p.count}× ${p.connector}`).join(", ");
}

type Specced = Pick<
	Electronic,
	| "kind"
	| "wattage"
	| "capacityMah"
	| "capacityWh"
	| "connectorA"
	| "connectorB"
	| "lengthM"
	| "storageGb"
	| "deviceType"
	| "chip"
	| "ramGb"
	| "caseMm"
	| "cellular"
	| "printTech"
	| "ink"
> &
	Partial<Pick<Electronic, "name" | "line">> & {
		ports?: readonly Pick<ElectronicPort, "connector" | "count">[];
	};

/**
 * The specs that tell one item of its kind from another, shortest first:
 * "20W · 2× USB-C" (or "1 m" for a MagSafe puck) for a charger, "USB-C to MagSafe 3 · 2 m" for a cable,
 * "10,000 mAh · 30W" for a power bank, and for a device what its type is told
 * apart by: "M2 Pro · 16 GB RAM · 512 GB" for a laptop, "256 GB" for a phone,
 * "41 mm · GPS" for a watch, "Inkjet · HP 923 ink" for a printer.
 */
export function electronicSpecs(item: Specced): string[] {
	const watts = item.wattage != null ? `${num(item.wattage)}W` : null;
	const ports = item.ports?.length ? portsSummary(item.ports) : null;
	switch (item.kind) {
		case ElectronicKind.Charger:
			// A puck on a cord (MagSafe) is told apart by its length.
			return [watts, ports, item.lengthM != null ? `${num(item.lengthM)} m` : null].filter((s): s is string => !!s);
		case ElectronicKind.PowerBank:
			return [item.capacityMah != null ? `${num(item.capacityMah)} mAh` : item.capacityWh != null ? `${num(item.capacityWh)} Wh` : null, watts, ports].filter(
				(s): s is string => !!s,
			);
		case ElectronicKind.Cable: {
			const ends = item.connectorA && item.connectorB ? `${item.connectorA} to ${item.connectorB}` : item.connectorA || item.connectorB;
			return [ends, item.lengthM != null ? `${num(item.lengthM)} m` : null, watts].filter((s): s is string => !!s);
		}
		case ElectronicKind.Device:
			return deviceSpecs(item);
		default:
			return [];
	}
}

/** "256 GB", or "1 TB" for a whole number of terabytes. */
const bytes = (gb: number) => (gb >= 1024 && gb % 1024 === 0 ? `${gb / 1024} TB` : `${gb} GB`);

/** A device's specs by its type, leaving out any its name already says ("41 mm GPS", "M2 Pro"). */
function deviceSpecs(item: Specced): string[] {
	const storage = item.storageGb != null ? bytes(item.storageGb) : null;
	let specs: (string | null)[];
	switch (item.deviceType) {
		case DeviceType.Laptop:
		case DeviceType.Desktop:
			specs = [item.chip, item.ramGb != null ? `${bytes(item.ramGb)} RAM` : null, storage];
			break;
		case DeviceType.Tablet:
			specs = [storage, item.cellular ? "Cellular" : null];
			break;
		case DeviceType.Watch:
			specs = [item.caseMm != null ? `${item.caseMm} mm` : null, item.cellular == null ? null : item.cellular ? "GPS + Cellular" : "GPS"];
			break;
		case DeviceType.Headphones:
			specs = [];
			break;
		case DeviceType.Printer:
			specs = [item.printTech, item.ink ? `${item.ink} ink` : null];
			break;
		default:
			specs = [storage];
	}
	const named = [item.line, item.name].filter(Boolean).join(" ").toLowerCase();
	return specs.filter((s): s is string => !!s && !named.includes(s.toLowerCase()));
}
