import { MOTION_EASING } from "@/lib/motion/presets";

export function islandContentVariants(reducedMotion: boolean) {
  return reducedMotion
    ? {
        enter: { opacity: 0 },
        center: { opacity: 1 },
        exit: { opacity: 0, transition: { duration: 0 } },
      }
    : {
        enter: { opacity: 0, y: 6, scale: 0.992, filter: "blur(4px)" },
        center: {
          opacity: 1,
          y: 0,
          scale: 1,
          filter: "blur(0px)",
          transition: {
            duration: 0.42,
            ease: MOTION_EASING.editorial,
            delay: 0.05,
          },
        },
        exit: {
          opacity: 0,
          y: -4,
          scale: 0.996,
          filter: "blur(3px)",
          transition: { duration: 0.2, ease: MOTION_EASING.editorial },
        },
      };
}

export const TASK_CROSSFADE = { duration: 0.55, ease: MOTION_EASING.editorial };