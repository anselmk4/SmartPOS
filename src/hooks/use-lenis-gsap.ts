"use client";

import { useEffect, useRef } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { LandingChapterId } from "@/config/landing-media";

gsap.registerPlugin(ScrollTrigger);

export interface LenisGsapState {
  /** Normalized global scroll progress 0..1 */
  scrollProgressRef: React.MutableRefObject<number>;
  /** Smooth scroll velocity for reactive 3D tilt */
  scrollVelocityRef: React.MutableRefObject<number>;
  /** Currently active chapter ID */
  activeChapterRef: React.MutableRefObject<LandingChapterId>;
  /** Normalized progress within the active chapter 0..1 */
  chapterProgressRef: React.MutableRefObject<number>;
}

interface UseLenisGsapOptions {
  enabled: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
}

export function useLenisGsap({ enabled, containerRef }: UseLenisGsapOptions): LenisGsapState {
  const scrollProgressRef = useRef<number>(0);
  const scrollVelocityRef = useRef<number>(0);
  const activeChapterRef = useRef<LandingChapterId>("hero");
  const chapterProgressRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Always track native scroll progress even when Lenis is disabled (e.g. reduced motion)
    if (!enabled) {
      const handleNativeScroll = () => {
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        scrollProgressRef.current = docHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / docHeight)) : 0;
      };
      window.addEventListener("scroll", handleNativeScroll, { passive: true });
      handleNativeScroll();
      return () => window.removeEventListener("scroll", handleNativeScroll);
    }

    const lenis = new Lenis({
      autoRaf: false,
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: "vertical",
      gestureOrientation: "vertical",
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.5,
    });

    const onLenisScroll = (e: { progress: number; velocity: number }) => {
      scrollProgressRef.current = Number.isFinite(e.progress) ? e.progress : 0;
      scrollVelocityRef.current = Number.isFinite(e.velocity) ? e.velocity : 0;
      ScrollTrigger.update();
    };

    lenis.on("scroll", onLenisScroll);

    const tickerCallback = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    // Keep Lenis & ScrollTrigger synced when async images/sections resize the document
    let resizeRaf: number | null = null;
    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
            resizeRaf = requestAnimationFrame(() => {
              lenis.resize();
              ScrollTrigger.refresh();
            });
          })
        : null;

    if (resizeObserver && document.body) {
      resizeObserver.observe(document.body);
    }

    // Chapter ScrollTriggers
    const ctx = gsap.context(() => {
      const root = containerRef.current ?? document;
      const chapterElements = root.querySelectorAll<HTMLElement>("[data-chapter]");

      chapterElements.forEach((el) => {
        const chapterId = el.dataset.chapter as LandingChapterId | undefined;
        if (!chapterId) return;

        ScrollTrigger.create({
          trigger: el,
          start: "top 60%",
          end: "bottom 40%",
          onEnter: () => {
            activeChapterRef.current = chapterId;
          },
          onEnterBack: () => {
            activeChapterRef.current = chapterId;
          },
          onUpdate: (self) => {
            if (self.isActive) {
              activeChapterRef.current = chapterId;
              chapterProgressRef.current = self.progress;
            }
          },
        });
      });
    }, containerRef);

    // Initial resize after layout settles
    const initTimer = window.setTimeout(() => {
      lenis.resize();
      ScrollTrigger.refresh();
    }, 150);

    return () => {
      window.clearTimeout(initTimer);
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
      resizeObserver?.disconnect();
      ctx.revert();
      gsap.ticker.remove(tickerCallback);
      lenis.off("scroll", onLenisScroll);
      lenis.destroy();
    };
  }, [enabled, containerRef]);

  return {
    scrollProgressRef,
    scrollVelocityRef,
    activeChapterRef,
    chapterProgressRef,
  };
}
