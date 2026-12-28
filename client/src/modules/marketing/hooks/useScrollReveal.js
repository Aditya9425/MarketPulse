import { useEffect, useRef, useState } from "react";

function prefersReducedMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Lightweight one-shot IntersectionObserver hook for CSS transform/opacity reveals.
 * Immediately marks elements visible when prefers-reduced-motion is active or
 * IntersectionObserver is unavailable (e.g., jsdom tests).
 */
export function useScrollReveal({ threshold = 0.12, rootMargin = "0px 0px -48px 0px" } = {}) {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(() => {
    if (typeof window === "undefined" || typeof window.IntersectionObserver !== "function") {
      return true;
    }
    return prefersReducedMotion();
  });

  useEffect(() => {
    const node = ref.current;
    if (!node || isVisible) return undefined;

    if (prefersReducedMotion() || typeof window.IntersectionObserver !== "function") {
      setIsVisible(true);
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isVisible, threshold, rootMargin]);

  return { ref, isVisible };
}
