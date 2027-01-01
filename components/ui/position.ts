export function position(
  kind: "panel" | "menu",
  anchor: Pick<DOMRect, "right" | "bottom" | "top">,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
) {
  const edge = kind === "menu" ? 8 : 10;
  const left = Math.max(8, Math.min(anchor.right - width, viewportWidth - width - edge));
  if (kind === "panel") return { left, top: anchor.bottom };
  const below = anchor.bottom + 4;
  const top = below + height <= viewportHeight - edge ? below : anchor.top - height - 4;
  return { left, top: Math.max(edge, top) };
}

export function followAnchor(node: HTMLElement, button: Element, kind: "menu" | "panel") {
  function align() {
    const rect = button.getBoundingClientRect();
    const { left, top } = position(kind, rect, node.offsetWidth, node.offsetHeight, innerWidth, innerHeight);
    node.style.setProperty("--left", left + "px");
    node.style.setProperty("--top", top + "px");
    node.style.setProperty("--origin", (rect.right - left) + "px " + (top < rect.top ? "100%" : "0"));
  }
  align();
  const observer = new ResizeObserver(align);
  observer.observe(node);
  observer.observe(button);
  window.addEventListener("resize", align);
  window.addEventListener("scroll", align, true);
  return () => {
    window.removeEventListener("scroll", align, true);
    window.removeEventListener("resize", align);
    observer.disconnect();
  };
}
