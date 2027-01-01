import { useLayoutEffect, useRef } from "react";

export function useKeyboard(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    const viewport = window.visualViewport;
    if (!open || !node || !viewport) return;
    const position = () => {
      node.style.setProperty("--keyboard", viewport.height+"px");
      const active = document.activeElement;
      if (active?.matches("textarea,input") && node.contains(active)) {
        active.scrollIntoView({ block: "nearest" });
      }
    };
    position();
    viewport.addEventListener("resize", position);
    viewport.addEventListener("scroll", position);
    return () => {
      node.style.removeProperty("--keyboard");
      viewport.removeEventListener("resize", position);
      viewport.removeEventListener("scroll", position);
    };
  }, [open]);
  return ref;
}
