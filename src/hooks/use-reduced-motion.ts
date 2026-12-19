"use client";

import { useEffect, useState } from "react";

export interface MotionCapabilities {
  prefersReducedMotion: boolean;
  isMobile: boolean;
  isTablet: boolean;
  /** True when 3D WebGL should render with full fidelity */
  enableFull3D: boolean;
}

export function useMotionCapabilities(): MotionCapabilities {
  const [state, setState] = useState<MotionCapabilities>({
    prefersReducedMotion: false,
    isMobile: false,
    isTablet: false,
    enableFull3D: true,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const update = () => {
      const width = window.innerWidth;
      const prefersReducedMotion = motionQuery.matches;
      const isMobile = width < 768;
      const isTablet = width >= 768 && width < 1024;

      setState({
        prefersReducedMotion,
        isMobile,
        isTablet,
        enableFull3D: !prefersReducedMotion && !isMobile,
      });
    };

    update();
    motionQuery.addEventListener("change", update);
    window.addEventListener("resize", update, { passive: true });

    return () => {
      motionQuery.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return state;
}
