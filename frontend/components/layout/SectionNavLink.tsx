"use client";

import React, { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { preloadSectionJs } from "@/lib/sectionPreload";

type SectionNavLinkProps = {
  href: string;
  resolveHref?: (href: string) => string;
  onSectionClick?: (href: string) => void;
  className?: string;
  activeClassName?: string;
  pendingClassName?: string;
  children:
    | React.ReactNode
    | ((state: { active: boolean; pending: boolean }) => React.ReactNode);
  "aria-label"?: string;
  title?: string;
};

/**
 * Mobile-safe section link: immediate pending/active feedback and explicit router navigation
 * (avoids waiting on soft-prefetch / shared-layout animations before the tap registers).
 */
export function SectionNavLink({
  href,
  resolveHref,
  onSectionClick,
  className = "",
  activeClassName = "",
  pendingClassName = "opacity-80",
  children,
  ...rest
}: SectionNavLinkProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const target = resolveHref ? resolveHref(href) : href;
  const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
  const [pending, setPending] = useState(false);

  const warmSection = useCallback(() => {
    preloadSectionJs(target);
    router.prefetch(target);
  }, [router, target]);

  const onClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      onSectionClick?.(href);
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.button !== 0
      ) {
        return;
      }
      e.preventDefault();
      if (target === pathname && isActive) {
        return;
      }
      warmSection();
      setPending(true);
      startTransition(() => {
        router.push(target);
      });
    },
    [href, isActive, onSectionClick, pathname, router, startTransition, target, warmSection]
  );

  React.useEffect(() => {
    if (pending && isActive) setPending(false);
  }, [pending, isActive]);

  const showActive = isActive || pending;
  const body =
    typeof children === "function"
      ? children({ active: showActive, pending: pending && !isActive })
      : children;

  return (
    <Link
      href={target}
      prefetch={false}
      scroll
      onClick={onClick}
      onPointerEnter={warmSection}
      onFocus={warmSection}
      onTouchStart={warmSection}
      aria-current={showActive ? "page" : undefined}
      className={`${className} ${showActive ? activeClassName : ""} ${
        pending && !isActive ? pendingClassName : ""
      }`}
      {...rest}
    >
      {body}
    </Link>
  );
}