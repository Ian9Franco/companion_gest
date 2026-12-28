"use client";

import { motion } from "framer-motion";
import { MousePointer2 } from "lucide-react";

// La punta sigue al borde del foco sin tapar el texto del control.
export function TourGhostCursor() {
  return (
    <motion.div
      className="absolute bottom-2 right-[18%] size-0"
      initial={{ opacity: 0, x: 9, y: 12 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ delay: 0.22, duration: 0.28, ease: "easeOut" }}
    >
      <motion.span
        className="absolute -left-2 -top-2 size-4 rounded-full border border-white bg-white/30"
        initial={{ scale: 0.5, opacity: 1 }}
        animate={{ scale: 2, opacity: 0 }}
        transition={{ delay: 0.5, duration: 0.55 }}
      />
      <MousePointer2 className="absolute -left-1 -top-1 size-6 fill-white text-zinc-900 drop-shadow-md" />
    </motion.div>
  );
}
