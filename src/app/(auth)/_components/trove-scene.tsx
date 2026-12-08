"use client";

import {
	Cable,
	Camera,
	Compass,
	Footprints,
	Glasses,
	Headphones,
	IdCard,
	Map as MapIcon,
	Plane,
	Shirt,
	SprayCan,
	Ticket,
	Toothbrush,
	type LucideIcon,
} from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";

import { accentStyle, getApp } from "@/lib/apps";
import { cn } from "@/lib/utils";

export type SceneStage = "scatter" | "gather" | "pack";

export interface SceneHandle {
	/** A keystroke: one item hops. */
	nudge(): void;
	/** A wrong answer: the case shakes its head. */
	flinch(): void;
}

interface Item {
	icon: LucideIcon;
	app: string;
	/** Where it floats at rest: x in % of the stage's width, y in % of its height (from the centre), tilt in degrees. */
	scatter: [number, number, number];
	/** How far it sits from the viewer: nearer items are larger and follow the pointer further. */
	depth: number;
}

/** A little of everything in the trove, each in its app's colour. */
const ITEMS: Item[] = [
	{ icon: Footprints, app: "closet", scatter: [-38, 6, 12], depth: 0.9 },
	{ icon: Headphones, app: "electronics", scatter: [-36, -18, -8], depth: 0.7 },
	{ icon: Shirt, app: "closet", scatter: [-22, -33, -10], depth: 1.25 },
	{ icon: Glasses, app: "closet", scatter: [-2, -41, 8], depth: 0.65 },
	{ icon: MapIcon, app: "trips", scatter: [24, -31, 9], depth: 1.1 },
	{ icon: Camera, app: "electronics", scatter: [38, -12, 14], depth: 0.8 },
	{ icon: Compass, app: "trips", scatter: [36, 10, -6], depth: 0.75 },
	{ icon: Ticket, app: "documents", scatter: [-31, 30, -9], depth: 1.05 },
	{ icon: Toothbrush, app: "bathroom", scatter: [-17, -11, 18], depth: 1.5 },
	{ icon: Cable, app: "electronics", scatter: [3, -20, -16], depth: 0.85 },
	{ icon: Plane, app: "trips", scatter: [15, -6, -14], depth: 1.6 },
	{ icon: SprayCan, app: "bathroom", scatter: [23, 15, 10], depth: 1.15 },
	{ icon: IdCard, app: "documents", scatter: [31, 31, 7], depth: 0.95 },
];

/** The case's depth, for parallax. */
const CASE_DEPTH = 0.35;
/** How far (px) the nearest things travel with the pointer. */
const PARALLAX = 16;

/**
 * Where each thing sits once gathered: a tidy staggered grid over the case,
 * rows of 5, 4, 4. Things keep their rough place (top ones go to the top row,
 * left ones to the left), so nothing crosses the stage to get there.
 */
const GATHER: [number, number][] = (() => {
	const rows = [
		{ y: -36, xs: [-26, -13, 0, 13, 26] },
		{ y: -22, xs: [-19.5, -6.5, 6.5, 19.5] },
		{ y: -8, xs: [-19.5, -6.5, 6.5, 19.5] },
	];
	const byHeight = ITEMS.map((_, i) => i).toSorted((a, b) => ITEMS[a].scatter[1] - ITEMS[b].scatter[1]);
	const at: [number, number][] = [];
	let taken = 0;
	for (const row of rows) {
		const members = byHeight.slice(taken, taken + row.xs.length).toSorted((a, b) => ITEMS[a].scatter[0] - ITEMS[b].scatter[0]);
		members.forEach((i, k) => (at[i] = [row.xs[k], row.y]));
		taken += row.xs.length;
	}
	return at;
})();

/** The last scene on screen, so the next step's can carry on from it. */
const memory: { stage: SceneStage | null; mounted: number; left: number; x: number; y: number } = { stage: null, mounted: 0, left: -Infinity, x: 0, y: 0 };

/**
 * Whether this frame follows straight on from another (a step change remounts
 * it). Read once, on mount; always false on the server and at first load.
 */
export function useSceneContinues() {
	// The next step renders before the last one unmounts, so "still mounted" counts too.
	const [continues] = useState(() => typeof window !== "undefined" && memory.stage !== null && (memory.mounted > 0 || performance.now() - memory.left < 600));
	return continues;
}

/**
 * The sign-in scene: a little of everything you own floats above an open case.
 * Once you've said who you are the things gather over it; when you're in they
 * drop inside, the lid shuts and the scene blooms into the app. The pointer
 * tilts the whole thing in depth. Everything moves on transforms and opacity
 * only; reduced motion keeps the arrangement and drops the movement.
 */
export function TroveScene({ stage, continued, className, ref }: { stage: SceneStage; continued?: boolean; className?: string; ref?: Ref<SceneHandle> }) {
	const reduce = useReducedMotion();
	// A step change remounts the frame; pick up where the last scene left off so
	// the things travel from there instead of arriving afresh.
	const [shown, setShown] = useState<SceneStage>(() => (continued && memory.stage) || stage);
	useEffect(() => {
		if (shown === stage) return;
		// Two frames, so the starting arrangement is on screen before it moves.
		let id = requestAnimationFrame(() => (id = requestAnimationFrame(() => setShown(stage))));
		return () => cancelAnimationFrame(id);
	}, [stage, shown]);
	useEffect(() => {
		memory.stage = shown;
	}, [shown]);
	useEffect(() => {
		memory.mounted++;
		return () => {
			memory.mounted--;
			memory.left = performance.now();
		};
	}, []);
	const tiles = useRef<(HTMLDivElement | null)[]>([]);
	const caseParts = useRef<(HTMLDivElement | null)[]>([]);
	const hops = useRef(0);

	// Pointer position across the window, -1…1, eased.
	const px = useMotionValue(continued ? memory.x : 0);
	const py = useMotionValue(continued ? memory.y : 0);
	const sx = useSpring(px, { stiffness: 60, damping: 18, mass: 0.8 });
	const sy = useSpring(py, { stiffness: 60, damping: 18, mass: 0.8 });

	useEffect(() => {
		if (reduce) return;
		const move = (e: PointerEvent) => {
			if (e.pointerType !== "mouse") return;
			px.set((memory.x = (e.clientX / window.innerWidth) * 2 - 1));
			py.set((memory.y = (e.clientY / window.innerHeight) * 2 - 1));
		};
		window.addEventListener("pointermove", move, { passive: true });
		return () => window.removeEventListener("pointermove", move);
	}, [reduce, px, py]);

	useImperativeHandle(
		ref,
		() => ({
			nudge() {
				if (reduce || stage === "pack") return;
				// Step through the items in a scattered order so neighbours rarely hop twice running.
				const i = (hops.current++ * 5) % ITEMS.length;
				tiles.current[i]?.animate(
					[
						{ scale: "1", rotate: "0deg" },
						{ scale: "1.16", rotate: "-7deg", offset: 0.35 },
						{ scale: "1", rotate: "0deg" },
					],
					{
						duration: 460,
						easing: "cubic-bezier(0.3, 0.7, 0.4, 1)",
					},
				);
			},
			flinch() {
				if (reduce) return;
				for (const part of caseParts.current)
					part?.animate([{ rotate: "0deg" }, { rotate: "-6deg" }, { rotate: "5deg" }, { rotate: "-3deg" }, { rotate: "1deg" }, { rotate: "0deg" }], {
						duration: 520,
						easing: "ease-out",
					});
			},
		}),
		[reduce, stage],
	);

	return (
		<div aria-hidden data-stage={shown} className={cn("scene", className)}>
			<span className="scene-floor" />
			<Slot x={sx} y={sy} depth={CASE_DEPTH} style={{ zIndex: 1 }}>
				<div ref={(el) => void (caseParts.current[0] = el)} className="scene-case">
					<span className="scene-shadow" />
					<span className="scene-mouth" />
					<span className="scene-lid" />
				</div>
			</Slot>
			{ITEMS.map((item, i) => {
				const app = getApp(item.app);
				const [gx, gy] = GATHER[i];
				const style = {
					...(app && accentStyle(app.accent)),
					"--sx": `${item.scatter[0]}cqw`,
					"--sy": `${item.scatter[1]}cqh`,
					"--sr": `${item.scatter[2]}deg`,
					"--gx": `${gx}cqw`,
					"--gy": `${gy}cqh`,
					"--kx": `${Math.round(item.scatter[0] * 0.12)}cqw`,
					"--size": `${(0.7 + item.depth * 0.3).toFixed(2)}`,
					"--i": i,
					// Bob on a slightly different rhythm each, so the scene never visibly loops.
					"--bob": `${5.2 + ((i * 7) % 5) * 0.55}s`,
					"--bob-delay": `${-((i * 1.3) % 5).toFixed(1)}s`,
				} as CSSProperties;
				return (
					<Slot key={i} x={sx} y={sy} depth={item.depth} style={{ zIndex: 2 }}>
						<div className="scene-item" style={style} data-far={item.depth < 0.8 || undefined}>
							<div ref={(el) => void (tiles.current[i] = el)} className="scene-tile">
								<item.icon className="scene-icon" strokeWidth={1.8} />
							</div>
						</div>
					</Slot>
				);
			})}
			<Slot x={sx} y={sy} depth={CASE_DEPTH} style={{ zIndex: 3 }}>
				<div ref={(el) => void (caseParts.current[1] = el)} className="scene-case">
					<span className="scene-bloom" />
					<span className="scene-body">
						<span className="scene-latch" />
					</span>
				</div>
			</Slot>
		</div>
	);
}

/** A point at the stage's centre that drifts with the pointer by its depth. */
function Slot({ x, y, depth, style, children }: { x: MotionValue<number>; y: MotionValue<number>; depth: number; style?: CSSProperties; children: ReactNode }) {
	const tx = useTransform(x, (v) => v * depth * PARALLAX);
	const ty = useTransform(y, (v) => v * depth * PARALLAX * 0.7);
	return (
		<motion.div className="scene-slot" style={{ ...style, x: tx, y: ty }}>
			{children}
		</motion.div>
	);
}
