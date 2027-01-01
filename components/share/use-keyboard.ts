import { useLayoutEffect, useRef } from "react";

export function useKeyboard() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    const dialog = node.closest("dialog");
    const viewport = window.visualViewport;
    if (!dialog || !viewport) return;
    function position() {
      const { height, offsetTop } = viewport!;
      dialog!.style.bottom = Math.max(0, innerHeight - height - offsetTop)+"px";
      dialog!.style.maxHeight = height+"px";
      node.style.maxHeight = Math.max(0, height - 88)+"px";
      node.dataset.tight = String(height < 410);
      const active = document.activeElement;
      if (active?.matches("textarea,input") && node.contains(active)) {
        active.scrollIntoView({ block: "nearest" });
      }
    }
    position();
    viewport.addEventListener("resize", position);
    viewport.addEventListener("scroll", position);
    return () => {
      viewport.removeEventListener("resize", position);
      viewport.removeEventListener("scroll", position);
    };
  }, []);
  return ref;
}
