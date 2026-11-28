"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * Presentational route-outlet wrapper: incoming view only (160/280ms, transform+opacity).
 * Keyed by pathname so each navigation plays the entrance once; never blocks navigation.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="page-enter">
      {children}
    </div>
  );
}
