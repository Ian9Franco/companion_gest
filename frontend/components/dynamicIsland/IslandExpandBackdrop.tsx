"use client";

import { motion } from "framer-motion";
import {
  islandBackdropDesktopClass,
  islandBackdropMobileClass,
} from "@/lib/dynamicIsland/islandGlass";
import { MOTION_EASING } from "@/lib/motion/presets";

type Props = {
  mobile: boolean;
  reducedMotion: boolean;
  onClose: () => void;
};

export function IslandExpandBackdrop({ mobile, reducedMotion, onClose }: Props) {
  return (
    <motion.div
      key="island-expand-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: reducedMotion ? 0 : 0.28 } }}
      transition={{
        duration: reducedMotion ? 0 : 0.38,
        ease: MOTION_EASING.editorial,
      }}
      className={`fixed inset-0 z-[90] ${mobile ? islandBackdropMobileClass() : islandBackdropDesktopClass()}`}
      role="presentation"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Cerrar panel"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
    </motion.div>
  );
}