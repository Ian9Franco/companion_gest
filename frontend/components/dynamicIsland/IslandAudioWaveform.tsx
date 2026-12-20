"use client";

import { motion } from "framer-motion";

type Props = {
  className?: string;
  variant?: "compact" | "prominent";
  playing?: boolean;
};

/** Visualizador de barras inspirado en Dynamic Island / Now Playing de Apple. */
export function IslandAudioWaveform({
  className = "",
  variant = "compact",
  playing = true,
}: Props) {
  const barCount = variant === "prominent" ? 5 : 4;
  const delays = variant === "prominent" ? [0, 0.08, 0.16, 0.24, 0.12] : [0, 0.1, 0.22, 0.14];
  const barW = variant === "prominent" ? "w-[3px]" : "w-[2.5px]";
  const barPx = variant === "prominent" ? 16 : 12;
  const containerH = variant === "prominent" ? "h-4" : "h-3";

  return (
    <span
      className={`inline-flex items-end justify-end gap-[2px] ${containerH} ${className}`}
      aria-hidden
    >
      {delays.slice(0, barCount).map((delay, i) => (
        <motion.span
          key={i}
          className={`${barW} block rounded-full bg-current`}
          style={{ height: barPx, transformOrigin: "bottom" }}
          animate={
            playing
              ? { scaleY: [0.32, 1, 0.42, 0.92, 0.36, 0.78] }
              : { scaleY: i % 2 === 0 ? 0.38 : 0.55 }
          }
          transition={
            playing
              ? {
                  duration: 0.82 + i * 0.06,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay,
                }
              : { duration: 0.2 }
          }
        />
      ))}
    </span>
  );
}