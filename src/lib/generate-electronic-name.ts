import type { Electronic, ElectronicPort } from "@/generated/prisma/client";
import { ElectronicKind } from "@/generated/prisma/enums";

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

type Specced = Pick<Electronic, "kind" | "wattage" | "capacityMah" | "capacityWh" | "connectorA" | "connectorB" | "lengthM" | "storageGb"> & {
	ports?: readonly Pick<ElectronicPort, "connector" | "count">[];
};

/**
 * The specs that tell one item of its kind from another, shortest first:
 * "20W · 2× USB-C" for a charger, "USB-C to MagSafe 3 · 2 m" for a cable,
 * "10,000 mAh · 30W" for a power bank, "256 GB" for a device.
 */
export function electronicSpecs(item: Specced): string[] {
	const watts = item.wattage != null ? `${num(item.wattage)}W` : null;
	const ports = item.ports?.length ? portsSummary(item.ports) : null;
	switch (item.kind) {
		case ElectronicKind.Charger:
			return [watts, ports].filter((s): s is string => !!s);
		case ElectronicKind.PowerBank:
			return [item.capacityMah != null ? `${num(item.capacityMah)} mAh` : item.capacityWh != null ? `${num(item.capacityWh)} Wh` : null, watts, ports].filter(
				(s): s is string => !!s,
			);
		case ElectronicKind.Cable: {
			const ends = item.connectorA && item.connectorB ? `${item.connectorA} to ${item.connectorB}` : item.connectorA || item.connectorB;
			return [ends, item.lengthM != null ? `${num(item.lengthM)} m` : null, watts].filter((s): s is string => !!s);
		}
		case ElectronicKind.Device:
			return item.storageGb != null ? [item.storageGb >= 1024 && item.storageGb % 1024 === 0 ? `${item.storageGb / 1024} TB` : `${item.storageGb} GB`] : [];
		default:
			return [];
	}
}
