import { useLayoutEffect, type RefObject } from "react";

// iPhones lay the keyboard over the page: only visualViewport tells what is left, and how far the page was moved up.
export function visibleArea(viewport: Pick<VisualViewport, "height" | "offsetTop" | "scale">, page: number) {
  if (viewport.scale > 1.01 || page - viewport.height < 120) return null;
  const top = Math.max(0, viewport.offsetTop);
  return { top, height: viewport.height, bottom: Math.max(0, page - top - viewport.height) };
}

export function useKeyboard(ref: RefObject<HTMLElement | null>, open = true) {
  useLayoutEffect(() => {
    const node = ref.current;
    const viewport = window.visualViewport;
    if (!open || !node || !viewport) return;
    const clear = () => {
      delete node.dataset.keyboard;
      for (const name of ["top", "height", "bottom"]) node.style.removeProperty("--visible-" + name);
    };
    const position = () => {
      const area = visibleArea(viewport, document.documentElement.clientHeight);
      if (!area) return clear();
      const active = document.activeElement;
      if (node.dataset.keyboard === undefined && active?.hasAttribute("data-fixed-field") && node.contains(active))
        active.dispatchEvent(new Event("keyboardopen"));
      node.dataset.keyboard = "";
      for (const [name, value] of Object.entries(area)) node.style.setProperty("--visible-" + name, value + "px");
      if (active?.matches("textarea,input") && !active.hasAttribute("data-fixed-field") && node.contains(active)) active.scrollIntoView({ block: "nearest" });
    };
    position();
    viewport.addEventListener("resize", position);
    viewport.addEventListener("scroll", position);
    return () => {
      clear();
      viewport.removeEventListener("resize", position);
      viewport.removeEventListener("scroll", position);
    };
  }, [ref, open]);
}
