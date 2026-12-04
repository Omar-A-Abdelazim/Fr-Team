"use client";

import { useEffect } from "react";

/** Stops the page behind an open drawer or dialog from scrolling, so touch scrolling goes to the panel. */
export function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [locked]);
}
