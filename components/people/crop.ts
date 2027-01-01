export function crop(width: number, height: number, zoom: number, x: number, y: number) {
  const size = Math.min(width,height) / zoom;
  const origin = (length: number, offset: number) =>
    Math.max(0, Math.min(length - size, (length - size) / 2 - offset));
  return { left: origin(width,x), top: origin(height,y), size };
}
