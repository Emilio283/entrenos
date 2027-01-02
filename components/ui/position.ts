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
