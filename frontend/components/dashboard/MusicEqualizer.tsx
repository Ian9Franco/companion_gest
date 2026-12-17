"use client";

import { motion } from "framer-motion";

/** Minimal 3-bar equalizer for playing state. */
export function MusicEqualizer({ className = "" }: { className?: string }) {
  const bars = [0, 0.15, 0.3];
  return (
    <span
      className={`inline-flex items-end gap-[2px] h-3 ${className}`}
      aria-hidden
    >
      {bars.map((delay, i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full bg-current opacity-90"
          animate={{ height: ["35%", "100%", "50%", "90%", "40%"] }}
          transition={{
            duration: 0.9,
            repeat: Infinity,
            ease: "easeInOut",
            delay,
          }}
          style={{ display: "inline-block", height: "40%" }}
        />
      ))}
    </span>
  );
}