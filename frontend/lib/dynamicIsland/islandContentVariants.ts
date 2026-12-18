import { MOTION_EASING } from "@/lib/motion/presets";

export function islandContentVariants(reducedMotion: boolean) {
  return reducedMotion
    ? {
        enter: { opacity: 0 },
        center: { opacity: 1 },
        exit: { opacity: 0, transition: { duration: 0 } },
      }
    : {
        enter: { opacity: 0, y: 10, scale: 0.985, filter: "blur(6px)" },
        center: {
          opacity: 1,
          y: 0,
          scale: 1,
          filter: "blur(0px)",
          transition: {
            duration: 0.38,
            ease: MOTION_EASING.editorial,
            delay: 0.07,
          },
        },
        exit: {
          opacity: 0,
          y: -8,
          scale: 0.99,
          filter: "blur(5px)",
          transition: { duration: 0.16, ease: MOTION_EASING.editorial },
        },
      };
}

export const TASK_CROSSFADE = { duration: 0.55, ease: MOTION_EASING.editorial };