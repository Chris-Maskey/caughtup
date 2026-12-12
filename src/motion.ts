import type { Transition } from "motion/react";

// Same curve as --ease-out in index.css.
export const easeOut: [number, number, number, number] = [0.23, 1, 0.32, 1];

// Critically damped: things that move on screen settle without overshoot.
export const spring: Transition = { type: "spring", duration: 0.45, bounce: 0 };

// MotionConfig drops travel and scale under reduced motion, but not filters, so blur goes through here.
export const blur = (px: number, reduce: boolean | null) => `blur(${reduce ? 0 : px}px)`;
