"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { islandPanelBodyClass } from "@/lib/dynamicIsland/islandGlass";
import { useIslandMobileViewport } from "@/lib/dynamicIsland/useIslandMobileViewport";
import { IslandPanelChrome } from "./IslandPanelChrome";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  id: string;
  ariaLabel: string;
  panelKey: string;
  ui: IslandUi;
  title: string;
  onCollapse: () => void;
  icon?: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  reducedMotion: boolean;
  showDragHandle?: boolean;
  ariaModal?: boolean;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
  bodyClassName?: string;
  chromeClassName?: string;
  children: ReactNode;
};

export function IslandExpandedPanel({
  id,
  ariaLabel,
  panelKey,
  ui,
  title,
  onCollapse,
  icon,
  subtitle,
  trailing,
  reducedMotion,
  showDragHandle,
  ariaModal,
  contentVariants,
  bodyClassName,
  chromeClassName,
  children,
}: Props) {
  const mobile = useIslandMobileViewport();
  const isModal = ariaModal ?? (mobile && showDragHandle !== false);

  return (
    <motion.div
      key={panelKey}
      id={id}
      role="dialog"
      aria-modal={isModal ? true : undefined}
      aria-label={ariaLabel}
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      data-dynamic-island-panel
      className="flex max-h-[calc(100dvh-1.5rem)] min-w-0 flex-col overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <IslandPanelChrome
        ui={ui}
        title={title}
        icon={icon}
        subtitle={subtitle}
        trailing={trailing}
        onCollapse={onCollapse}
        reducedMotion={reducedMotion}
        showDragHandle={showDragHandle}
        className={chromeClassName}
      />
      <div className={bodyClassName ?? islandPanelBodyClass()}>{children}</div>
    </motion.div>
  );
}