/**
 * Shared motion. Things that move between places (a selected pill, a tab's
 * underline) travel on one quick, well-damped spring so they feel physical but
 * settle without wobble. Reduced motion turns every one of them into a jump.
 */
export const GLIDE = { type: "spring", stiffness: 520, damping: 38, mass: 0.7 } as const;

/** A softer spring for things that pop in (a checkmark, a count). */
export const POP = { type: "spring", stiffness: 600, damping: 26, mass: 0.6 } as const;

export const INSTANT = { duration: 0 } as const;
