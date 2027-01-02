export const noStore = { "Cache-Control": "private, no-store" };

export function photoHeaders(immutable: boolean) {
  return new Headers({
    "Content-Type": "image/jpeg",
    "X-Content-Type-Options": "nosniff",
    ...(immutable ? { "Cache-Control": "private, max-age=31536000, immutable", Vary: "Cookie" } : noStore),
  });
}
