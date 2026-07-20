"use client";

import { useEffect, useState } from "react";

/**
 * Hide-on-scroll: true after scrolling down past `hideAfter`, false again on
 * any scroll up. rAF-throttled; ignores sub-pixel jitter. While `disabled`
 * the element is forced visible (e.g. an open menu must not slide away).
 */
export function useHideOnScroll(hideAfter = 120, disabled = false) {
  const [hidden, setHidden] = useState(false);

  // Reset during render when `disabled` flips on (React's sanctioned
  // "adjust state on prop change" pattern — no effect involved).
  const [prevDisabled, setPrevDisabled] = useState(disabled);
  if (disabled !== prevDisabled) {
    setPrevDisabled(disabled);
    if (disabled) setHidden(false);
  }

  useEffect(() => {
    if (disabled) return;
    let lastY = window.scrollY;
    let ticking = false;

    function update() {
      const y = window.scrollY;
      const delta = y - lastY;
      if (Math.abs(delta) > 8 && y > 0) {
        if (delta > 0 && y > hideAfter) {
          setHidden(true);
        } else if (delta < 0) {
          setHidden(false);
        }
        lastY = y;
      }
      ticking = false;
    }

    function onScroll() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [hideAfter, disabled]);

  return hidden;
}
