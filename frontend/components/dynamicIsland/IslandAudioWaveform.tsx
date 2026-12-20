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
  const heights = variant === "prominent" ? [0, 0.08, 0.16, 0.24, 0.12] : [0, 0.1, 0.22, 0.14];
  const barW = variant === "prominent" ? "w-[3px]" : "w-[2.5px]";
  const containerH = variant === "prominent" ? "h-4" : "h-3";

  return (
    <span
      className={`inline-flex items-end justify-end gap-[2px] ${containerH} ${className}`}
      aria-hidden
    >
      {heights.slice(0, barCount).map((delay, i) => (
        <motion.span
          key={i}
          className={`${barW} rounded-full bg-current`}
          animate={
            playing
              ? { height: ["28%", "100%", "42%", "88%", "36%", "72%"] }
              : { height: i % 2 === 0 ? "32%" : "52%" }
          }
          transition={
            playing
              ? {
                  duration: 0.85 + i * 0.05,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay,
                }
              : { duration: 0.2 }
          }
          style={{ display: "inline-block", height: playing ? "40%" : undefined }}
        />
      ))}
    </span>
  );
}