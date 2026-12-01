"use client";

import { useEffect } from "react";

/**
 * One delegated pointer listener that powers the hover effects marked in markup:
 *  - data-tilt ("" | "soft"): the element leans toward the cursor in 3D, with a light that follows it
 *  - data-spot: only the light that follows the cursor (for flat things like tiles)
 *  - data-magnet: the element is pulled a few pixels toward the cursor
 * It only writes CSS variables; globals.css does the drawing. Off for touch screens and reduced motion.
 */
export function FxLayer() {
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches) return;

    let frame = 0;
    let last: PointerEvent | null = null;
    const active = new Set<HTMLElement>();

    const reset = (el: HTMLElement) => {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--tx", "0px");
      el.style.setProperty("--ty", "0px");
      el.removeAttribute("data-fx-on");
    };

    const paint = () => {
      frame = 0;
      const e = last;
      if (!e) return;
      const target = e.target instanceof Element ? e.target : null;
      const hits = new Set<HTMLElement>();
      for (const sel of ["[data-tilt]", "[data-spot]", "[data-magnet]"]) {
        const el = target?.closest<HTMLElement>(sel);
        if (el) hits.add(el);
      }
      for (const el of active) if (!hits.has(el)) reset(el);
      active.clear();

      for (const el of hits) {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        el.setAttribute("data-fx-on", "");
        if (!calm.matches && el.hasAttribute("data-tilt")) {
          const max = el.dataset.tilt === "soft" ? 2.5 : 7;
          el.style.setProperty("--rx", `${((0.5 - y) * max).toFixed(2)}deg`);
          el.style.setProperty("--ry", `${((x - 0.5) * max).toFixed(2)}deg`);
        }
        if (!calm.matches && el.hasAttribute("data-magnet")) {
          el.style.setProperty("--tx", `${((x - 0.5) * 10).toFixed(1)}px`);
          el.style.setProperty("--ty", `${((y - 0.5) * 8).toFixed(1)}px`);
        }
        active.add(el);
      }
    };

    const move = (e: PointerEvent) => {
      last = e;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const leave = () => {
      for (const el of active) reset(el);
      active.clear();
    };

    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
      if (frame) cancelAnimationFrame(frame);
      leave();
    };
  }, []);

  return null;
}
