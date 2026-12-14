"use client";

import React from "react";
import { motion } from "framer-motion";
import { BENTO_ITEM_VARIANTS, PAGE_STACK_VARIANTS } from "@/lib/motion/presets";

/**
 * Envuelve cada hijo directo y lo hace entrar en secuencia,
 * igual que las secciones del dashboard.
 */
export function RevealStack({
  className,
  itemClassName,
  children,
}: {
  className?: string;
  itemClassName?: string | ((index: number) => string | undefined);
  children: React.ReactNode;
}) {
  const items = React.Children.toArray(children);
  return (
    <motion.div className={className} initial="hidden" animate="visible" variants={PAGE_STACK_VARIANTS}>
      {items.map((child, index) => (
        <motion.div
          key={index}
          variants={BENTO_ITEM_VARIANTS}
          className={
            typeof itemClassName === "function" ? itemClassName(index) : itemClassName
          }
        >
          {child}
        </motion.div>
      ))}
    </motion.div>
  );
}
