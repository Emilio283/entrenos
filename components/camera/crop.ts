export function crop(width: number, height: number, viewWidth: number, viewHeight: number) {
  const scale = Math.min(width / viewWidth, height / viewHeight);
  const w = viewWidth * scale;
  const h = viewHeight * scale;
  return [(width - w) / 2, (height - h) / 2, w, h] as const;
}

export function drawFrame(source: HTMLVideoElement, canvas: HTMLCanvasElement) {
  const { width, height } = source.getBoundingClientRect();
  const context = canvas.getContext("2d");
  if (!width || !height || !context) throw new Error();
  const frame = crop(source.videoWidth, source.videoHeight, width, height);
  canvas.width = Math.round(frame[2]);
  canvas.height = Math.round(frame[3]);
  // A selfie is saved as it looked while aiming, like the iPhone's own camera with "Mirror Front Camera".
  if (source.style.transform) {
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(source, ...frame, 0, 0, canvas.width, canvas.height);
}
