import { expect, test, vi } from "vitest";
import { openOnce } from "./workouts";

test("a single request returns the image and optional UTF-8 note", async () => {
  const text = "¡Bien! 🏋🏽‍♀️";
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response("image", {
      headers: { "X-Workout-Note": Buffer.from(text).toString("base64url") },
    }))
    .mockResolvedValueOnce(new Response("image")));
  try {
    const result = await openOnce("p");
    expect(result.note).toBe(text);
    expect(await result.photo.text()).toBe("image");
    expect((await openOnce("q")).note).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
