/**
 * Keeps a scrolling strip's current item in view: when `index` changes, the strip
 * scrolls (horizontally only) so that child sits in the middle. Strips that fit
 * don't move. The strip must be `position: relative` (children measure from it).
 */

import { useEffect, useRef } from "react";

export function useKeepInView<T extends HTMLElement = HTMLDivElement>(index: number | undefined) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const strip = ref.current;
    if (!strip || index === undefined || strip.scrollWidth <= strip.clientWidth) return;
    const item = strip.children[index];
    if (!(item instanceof HTMLElement)) return;
    const left = item.offsetLeft - (strip.clientWidth - item.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [index]);
  return ref;
}
