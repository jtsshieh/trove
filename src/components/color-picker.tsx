"use client";

import { Pipette } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

const HEX = /^#[0-9a-f]{6}$/i;
const CHECKER = "repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 50% / 8px 8px";

/**
 * Picks an exact shade. The swatch opens a popover with the item's photos: point
 * at one to preview the color under the cursor, click to take it. A hex field and
 * the system picker cover shades that aren't in a photo, and where the browser
 * has one, a screen eyedropper picks from anywhere.
 */
export function ColorPicker({
	value,
	onChange,
	imageKeys,
	fallback,
	disabled,
	className,
}: {
	value: string | null;
	onChange: (hex: string | null) => void;
	/** The item's photos, primary first, to eyedrop from. */
	imageKeys: readonly string[];
	/** What the swatch shows with no exact shade (e.g. the color family's chip). */
	fallback?: string;
	disabled?: boolean;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const [photo, setPhoto] = useState(0);
	const [hover, setHover] = useState<string | null>(null);
	// The hex field's text while typing; re-synced when the value changes elsewhere.
	const [draft, setDraft] = useState(value ?? "");
	const [synced, setSynced] = useState(value);
	if (synced !== value) {
		setSynced(value);
		setDraft(value ?? "");
	}
	const canvas = useRef<HTMLCanvasElement | null>(null);
	const img = useRef<HTMLImageElement>(null);
	const key = imageKeys[Math.min(photo, imageKeys.length - 1)];
	const hasScreenDropper = typeof window !== "undefined" && "EyeDropper" in window;

	/** Draws the shown photo into an offscreen canvas at its natural size, once per photo. */
	function ensureCanvas() {
		const el = img.current;
		if (!el?.complete || !el.naturalWidth) return null;
		if (canvas.current?.dataset.src === el.currentSrc) return canvas.current;
		const c = document.createElement("canvas");
		c.width = el.naturalWidth;
		c.height = el.naturalHeight;
		c.dataset.src = el.currentSrc;
		c.getContext("2d", { willReadFrequently: true })?.drawImage(el, 0, 0);
		canvas.current = c;
		return c;
	}

	/** The average of a small square of the photo under the pointer, or null off the photo. */
	function sampleAt(clientX: number, clientY: number) {
		const el = img.current;
		const c = ensureCanvas();
		const ctx = c?.getContext("2d", { willReadFrequently: true });
		if (!el || !c || !ctx) return null;
		// The photo is object-contain: map the pointer into the drawn image's box.
		const box = el.getBoundingClientRect();
		const scale = Math.min(box.width / c.width, box.height / c.height);
		const left = box.left + (box.width - c.width * scale) / 2;
		const top = box.top + (box.height - c.height * scale) / 2;
		const x = Math.floor((clientX - left) / scale);
		const y = Math.floor((clientY - top) / scale);
		if (x < 0 || y < 0 || x >= c.width || y >= c.height) return null;
		const r = Math.max(1, Math.round(c.width / 256));
		const sx = Math.max(0, x - r);
		const sy = Math.max(0, y - r);
		const { data } = ctx.getImageData(sx, sy, Math.min(c.width - sx, r * 2 + 1), Math.min(c.height - sy, r * 2 + 1));
		let red = 0;
		let green = 0;
		let blue = 0;
		let n = 0;
		for (let i = 0; i < data.length; i += 4) {
			if (data[i + 3] < 128) continue;
			red += data[i];
			green += data[i + 1];
			blue += data[i + 2];
			n++;
		}
		if (!n) return null;
		const h = (v: number) =>
			Math.round(v / n)
				.toString(16)
				.padStart(2, "0");
		return `#${h(red)}${h(green)}${h(blue)}`;
	}

	async function pickFromScreen() {
		try {
			// The EyeDropper API (Chromium); the button only shows where it exists.
			const dropper = new (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper();
			const { sRGBHex } = await dropper.open();
			onChange(sRGBHex.toLowerCase());
		} catch {
			// Dismissed.
		}
	}

	const shown = hover ?? value;
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				disabled={disabled}
				aria-label={value ? `Exact shade ${value}` : "Pick the exact shade"}
				title={value ? `Exact shade ${value}` : "Pick the exact shade"}
				className={cn(
					"size-8 shrink-0 cursor-pointer rounded-full shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.25)] ring-2 ring-white outline-none focus-visible:shadow-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50",
					className,
				)}
				style={{ background: value ?? fallback ?? CHECKER }}
			/>
			<PopoverContent align="start" className="w-80 gap-2">
				{key ? (
					<>
						<div className="relative overflow-hidden rounded-lg bg-white">
							<button
								type="button"
								aria-label="Take the color under the pointer"
								className="block w-full cursor-crosshair outline-none focus-visible:shadow-[var(--focus-ring)]"
								onPointerMove={(e) => setHover(sampleAt(e.clientX, e.clientY))}
								onPointerLeave={() => setHover(null)}
								onClick={(e) => {
									const picked = sampleAt(e.clientX, e.clientY);
									if (picked) onChange(picked);
								}}
							>
								{/* eslint-disable-next-line @next/next/no-img-element */}
								<img ref={img} src={imageSrc(key)} alt="" crossOrigin="anonymous" draggable={false} className="aspect-square w-full object-contain" />
							</button>
							<span className="text-meta pointer-events-none absolute bottom-1.5 left-1.5 rounded-full bg-black/55 px-2 py-0.5 text-white">
								{hover ? "Click to take this color" : "Point at the photo"}
							</span>
						</div>
						{imageKeys.length > 1 && (
							<div className="flex gap-1">
								{imageKeys.map((k, i) => (
									<button
										key={k}
										type="button"
										onClick={() => setPhoto(i)}
										aria-label={`Photo ${i + 1}`}
										className={cn("size-9 overflow-hidden rounded-md bg-white ring-1 ring-black/10", i === photo && "ring-brand ring-2")}
									>
										{/* eslint-disable-next-line @next/next/no-img-element */}
										<img src={imageSrc(k)} alt="" className="size-full object-contain" />
									</button>
								))}
							</div>
						)}
					</>
				) : (
					<p className="text-meta text-muted-foreground">Add a photo to pick a color from it.</p>
				)}
				<div className="flex items-center gap-2">
					<label
						className="relative size-8 shrink-0 cursor-pointer rounded-full shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.25)]"
						style={{ background: shown ?? CHECKER }}
						title="Open the system color picker"
					>
						<span className="sr-only">System color picker</span>
						<input
							type="color"
							value={value ?? "#888888"}
							onChange={(e) => onChange(e.target.value)}
							className="absolute inset-0 size-full cursor-pointer opacity-0"
						/>
					</label>
					<Input
						aria-label="Hex"
						value={hover ?? draft}
						placeholder="#rrggbb"
						spellCheck={false}
						className="font-mono"
						onChange={(e) => {
							setDraft(e.target.value);
							const v = e.target.value.trim();
							const hex = v.startsWith("#") ? v : `#${v}`;
							if (HEX.test(hex)) onChange(hex.toLowerCase());
						}}
					/>
					{hasScreenDropper && (
						<Button
							type="button"
							variant="ghost"
							size="icon"
							onClick={pickFromScreen}
							aria-label="Pick from anywhere on screen"
							title="Pick from anywhere on screen"
						>
							<Pipette />
						</Button>
					)}
				</div>
				{value && (
					<Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => onChange(null)}>
						Clear exact shade
					</Button>
				)}
			</PopoverContent>
		</Popover>
	);
}
