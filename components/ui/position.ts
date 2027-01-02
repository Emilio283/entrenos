export function position(
  kind: "panel" | "menu",
  anchor: Pick<DOMRect, "right" | "bottom" | "top">,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  start?: { x: number; left: number; right: number },
) {
  const edge = kind === "menu" ? 8 : 10;
  const right = Math.min(start?.right ?? viewportWidth, viewportWidth - edge);
  const left = Math.max(8, start?.left ?? 0, Math.min(start?.x ?? anchor.right - width, right - width));
  if (start) return { left, top: Math.max(edge, anchor.bottom + 4) };
  if (kind === "panel") return { left, top: anchor.bottom };
  const below = anchor.bottom + 4;
  const above = below + height > viewportHeight - edge && anchor.top > viewportHeight - anchor.bottom;
  const top = above ? anchor.top - height - 4 : below;
  return { left, top: Math.max(edge, Math.min(top, viewportHeight - height - edge)) };
}

export function followAnchor(node: HTMLElement, button: Element, kind: "menu" | "panel", alignment?: "start") {
  const content = alignment === "start" ? button.closest("main") : null;
  function align() {
    const rect = button.getBoundingClientRect();
    const bounds = innerWidth >= 900 && content ? content.getBoundingClientRect() : undefined;
    const { left, top } = position(kind, rect, node.offsetWidth, node.offsetHeight, innerWidth, innerHeight,
      bounds && { x: rect.left, left: bounds.left, right: bounds.right });
    node.style.setProperty("--left", left + "px");
    node.style.setProperty("--top", top + "px");
    const x = kind === "menu" ? rect.left + rect.width / 2 : rect.right;
    const origin = Math.max(0, Math.min(node.offsetWidth, x - left));
    node.style.setProperty("--origin", bounds ? "top left" : origin + "px " + (top < rect.top ? "100%" : "0"));
  }
  align();
  const observer = new ResizeObserver(align);
  observer.observe(node);
  observer.observe(button);
  if (content) observer.observe(content);
  window.addEventListener("resize", align);
  window.addEventListener("scroll", align, true);
  return () => {
    window.removeEventListener("scroll", align, true);
    window.removeEventListener("resize", align);
    observer.disconnect();
  };
}
