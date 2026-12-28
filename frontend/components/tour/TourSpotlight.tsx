"use client";

import { motion } from "framer-motion";
import type { TourRect } from "@/lib/tour/geometry";
import { TourGhostCursor } from "./TourGhostCursor";

export function TourSpotlight({ rect, reducedMotion, stepId }: {
  rect: TourRect | null;
  reducedMotion: boolean;
  stepId: string;
}) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {!rect ? <div className="absolute inset-0 bg-black/55" /> : (
        <motion.div
          initial={false}
          animate={{
            left: rect.left - 6, top: rect.top - 6,
            width: rect.width + 12, height: rect.height + 12,
          }}
          transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="absolute rounded-[18px] border border-white/95"
          style={{ boxShadow: "0 0 0 100vmax rgb(8 12 22 / 58%), 0 0 22px #bae6fd80, inset 0 0 0 1px #ffffff55" }}
        >
          <motion.span
            className="absolute inset-0 rounded-[inherit] bg-black/55"
            initial={{ opacity: reducedMotion ? 0 : 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
          />
          {!reducedMotion && <TourGhostCursor key={stepId} />}
        </motion.div>
      )}
    </div>
  );
}
