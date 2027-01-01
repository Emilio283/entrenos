export function crop(width: number, height: number, viewWidth: number, viewHeight: number) {
  const scale = Math.min(width / viewWidth, height / viewHeight);
  const w = viewWidth * scale;
  const h = viewHeight * scale;
  return [(width - w) / 2, (height - h) / 2, w, h] as const;
}
