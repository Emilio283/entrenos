export const workoutPhoto = { longest: 1600, pixels: 11_520_000, bytes: 4_000_000, inputPixels: 25_000_000, quality: 90 };
export const typePhoto = { longest: 960, pixels: 4_000_000, bytes: 950_000, inputPixels: 4_000_000, quality: 80 };

export function photoSize(width: number, height: number, limits = workoutPhoto) {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const target = 720;
  const extreme = long * target > short * workoutPhoto.longest;
  const edge = extreme
    ? Math.min(Math.round(long * target / short), Math.floor(limits.pixels / target))
    : limits.longest;
  const scale = Math.min(1, edge / long);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
