"use client";

import { useRef, useState, type PointerEvent } from "react";

import { primaryImageKey, type ClothingWithImages } from "@/lib/item-images";
import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

/** Per-piece placement on the cover canvas: center (0–1) + width fraction. */
interface CoverSpot {
	x: number;
	y: number;
	scale: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Checkerboard fill to signal a transparent cover background. */
const CHECKER = "repeating-conic-gradient(#e7e7ea 0% 25%, #ffffff 0% 50%) 50% / 14px 14px";

function loadImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = reject;
		img.src = src;
	});
}

/**
 * The arrangement behind an outfit's cover: where each photographed piece sits
 * and how big it is, plus a background. New pieces drop into a grid; pieces the
 * user moved keep their place. `compose()` renders it to a webp file.
 */
export function useCoverArrangement(pieces: ClothingWithImages[]) {
	const photographed = pieces.filter((p) => primaryImageKey(p));
	const ids = photographed.map((p) => p.id);
	const [spots, setSpots] = useState<Record<string, CoverSpot>>({});
	const [order, setOrder] = useState<string[]>([]);
	const [background, setBackground] = useState<string>("transparent");
	const [touched, setTouched] = useState(false);

	// Re-seed whenever the set of photographed pieces changes.
	const key = ids.join(",");
	const [seededFor, setSeededFor] = useState<string | null>(null);
	if (seededFor !== key) {
		setSeededFor(key);
		setOrder((prev) => {
			const kept = prev.filter((id) => ids.includes(id));
			return [...kept, ...ids.filter((id) => !kept.includes(id))];
		});
		setSpots((prev) => {
			const cols = Math.max(1, Math.ceil(Math.sqrt(ids.length)));
			const rows = Math.max(1, Math.ceil(ids.length / cols));
			const scale = Math.min(0.55, 0.94 / cols);
			const next: Record<string, CoverSpot> = {};
			ids.forEach((id, i) => {
				next[id] = prev[id] ?? { x: ((i % cols) + 0.5) / cols, y: (Math.floor(i / cols) + 0.5) / rows, scale };
			});
			return next;
		});
	}

	const byId = new Map(photographed.map((p) => [p.id, p]));

	async function compose(): Promise<File | null> {
		const drawn = order.filter((id) => byId.has(id) && spots[id]);
		if (drawn.length === 0) return null;
		const S = 1024;
		const canvas = document.createElement("canvas");
		canvas.width = S;
		canvas.height = S;
		const ctx = canvas.getContext("2d");
		if (!ctx) return null;
		if (background !== "transparent") {
			ctx.fillStyle = background;
			ctx.fillRect(0, 0, S, S);
		}
		for (const id of drawn) {
			const spot = spots[id]!;
			const img = await loadImage(imageSrc(primaryImageKey(byId.get(id)!)!));
			const side = spot.scale * S;
			ctx.drawImage(img, spot.x * S - side / 2, spot.y * S - side / 2, side, side);
		}
		const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.92));
		return blob ? new File([blob], "cover.webp", { type: "image/webp" }) : null;
	}

	return {
		photographed,
		spots,
		order,
		background,
		/** True once the user moved, resized or recolored anything. */
		touched,
		setBackground: (bg: string) => {
			setBackground(bg);
			setTouched(true);
		},
		setSpots: (fn: (prev: Record<string, CoverSpot>) => Record<string, CoverSpot>) => {
			setSpots(fn);
			setTouched(true);
		},
		bringFront: (id: string) => setOrder((prev) => [...prev.filter((x) => x !== id), id]),
		compose,
	};
}

export type CoverArrangement = ReturnType<typeof useCoverArrangement>;

/** Drag pieces to arrange the cover; drag a corner to resize. */
export function CoverComposer({ arrangement, className }: { arrangement: CoverArrangement; className?: string }) {
	const { spots, order, background, photographed } = arrangement;
	const byId = new Map(photographed.map((p) => [p.id, p]));
	const canvasRef = useRef<HTMLDivElement>(null);
	const dragRef = useRef<{ id: string; mode: "move" | "resize"; sx: number; sy: number; spot: CoverSpot; side: number } | null>(null);

	function start(e: PointerEvent<HTMLElement>, id: string, mode: "move" | "resize") {
		e.stopPropagation();
		const spot = spots[id];
		if (!spot) return;
		if (mode === "move") arrangement.bringFront(id);
		dragRef.current = { id, mode, sx: e.clientX, sy: e.clientY, spot, side: canvasRef.current?.getBoundingClientRect().width ?? 1 };
		e.currentTarget.setPointerCapture(e.pointerId);
	}

	function move(e: PointerEvent<HTMLElement>) {
		const d = dragRef.current;
		if (!d) return;
		const dx = (e.clientX - d.sx) / d.side;
		const dy = (e.clientY - d.sy) / d.side;
		arrangement.setSpots((prev) => {
			const cur = prev[d.id];
			if (!cur) return prev;
			return d.mode === "move"
				? { ...prev, [d.id]: { ...cur, x: clamp(d.spot.x + dx, 0, 1), y: clamp(d.spot.y + dy, 0, 1) } }
				: { ...prev, [d.id]: { ...cur, scale: clamp(d.spot.scale + (dx + dy), 0.1, 1.4) } };
		});
	}

	function end(e: PointerEvent<HTMLElement>) {
		dragRef.current = null;
		try {
			e.currentTarget.releasePointerCapture(e.pointerId);
		} catch {
			/* already released */
		}
	}

	return (
		<div className={cn("flex flex-col gap-2", className)}>
			<div
				ref={canvasRef}
				style={{ background: background === "transparent" ? CHECKER : background }}
				className="relative aspect-square w-full touch-none overflow-hidden rounded-xl shadow-[inset_0_0_0_0.5px_color-mix(in_oklch,var(--brand)_25%,rgb(0_0_0/0.1))]"
			>
				{order.map((id) => {
					const piece = byId.get(id);
					const spot = spots[id];
					const key = piece && primaryImageKey(piece);
					if (!key || !spot) return null;
					return (
						<div
							key={id}
							onPointerDown={(e) => start(e, id, "move")}
							onPointerMove={move}
							onPointerUp={end}
							onPointerCancel={end}
							style={{
								left: `${(spot.x - spot.scale / 2) * 100}%`,
								top: `${(spot.y - spot.scale / 2) * 100}%`,
								width: `${spot.scale * 100}%`,
								height: `${spot.scale * 100}%`,
							}}
							className="group/spot absolute cursor-grab touch-none active:cursor-grabbing"
						>
							{/* eslint-disable-next-line @next/next/no-img-element */}
							<img src={imageSrc(key)} alt="" draggable={false} className="pointer-events-none size-full object-contain select-none" />
							<span
								onPointerDown={(e) => start(e, id, "resize")}
								onPointerMove={move}
								onPointerUp={end}
								className="absolute right-0 bottom-0 size-3.5 translate-x-1/3 translate-y-1/3 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-brand opacity-0 shadow-sm transition-opacity group-hover/spot:opacity-100"
							/>
						</div>
					);
				})}
			</div>
			<div className="flex items-center gap-1.5 text-meta text-muted-foreground">
				<span className="mr-auto">Drag to arrange</span>
				<Swatch
					label="Transparent"
					active={background === "transparent"}
					style={{ background: CHECKER }}
					onClick={() => arrangement.setBackground("transparent")}
				/>
				<Swatch label="White" active={background === "#ffffff"} style={{ background: "#ffffff" }} onClick={() => arrangement.setBackground("#ffffff")} />
				<Swatch label="Stone" active={background === "#f1efea"} style={{ background: "#f1efea" }} onClick={() => arrangement.setBackground("#f1efea")} />
			</div>
		</div>
	);
}

function Swatch({ label, active, style, onClick }: { label: string; active: boolean; style: React.CSSProperties; onClick: () => void }) {
	return (
		<button
			type="button"
			title={label}
			aria-label={`${label} background`}
			aria-pressed={active}
			onClick={onClick}
			style={style}
			className={cn(
				"size-5 rounded-full shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.2)] outline-none transition-transform duration-(--dur-fast) hover:scale-110 focus-visible:shadow-[var(--focus-ring)]",
				active && "ring-2 ring-brand ring-offset-1",
			)}
		/>
	);
}
