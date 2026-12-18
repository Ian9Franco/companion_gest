"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { islandPanelBodyClass } from "@/lib/dynamicIsland/islandGlass";
import { IslandPanelChrome } from "./IslandPanelChrome";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  id: string;
  ariaLabel: string;
  panelKey: string;
  ui: IslandUi;
  title: string;
  onCollapse: () => void;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  reducedMotion: boolean;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
  children: ReactNode;
};

export function IslandExpandedPanel({
  id,
  ariaLabel,
  panelKey,
  ui,
  title,
  onCollapse,
  subtitle,
  trailing,
  reducedMotion,
  contentVariants,
  children,
}: Props) {
  return (
    <motion.div
      key={panelKey}
      id={id}
      role="dialog"
      aria-label={ariaLabel}
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      data-dynamic-island-panel
      className="flex max-h-[min(36rem,74dvh)] min-w-0 flex-col"
    >
      <IslandPanelChrome
        ui={ui}
        title={title}
        subtitle={subtitle}
        trailing={trailing}
        onCollapse={onCollapse}
        reducedMotion={reducedMotion}
      />
      <div className={islandPanelBodyClass()}>{children}</div>
    </motion.div>
  );
}