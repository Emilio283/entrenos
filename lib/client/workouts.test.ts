import { expect, test, vi } from "vitest";
import { openOnce, joinWorkout, saveWorkout } from "./workouts";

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

test("both draft endpoints send the editor's owner", async () => {
  const fetch = vi.fn(async (_url: string, init: RequestInit) =>
    Response.json(JSON.parse(String((init.body as FormData).get("data")))));
  vi.stubGlobal("fetch", fetch);
  try {
    const draft = { id: "d", type: "gym", people: [], photo: null, once: false, owner: "a" };
    expect(await saveWorkout("g", draft)).toMatchObject({ owner: "a" });
    expect(await joinWorkout("g", "p", null, false, undefined, "a")).toEqual({ owner: "a", once: false });
    expect(await joinWorkout("g", "p", new Blob(), false, undefined, "a", "2026-12-31", draft.id))
      .toMatchObject({ id: draft.id, owner: "a", expectedDate: "2026-12-31" });
  } finally {
    vi.unstubAllGlobals();
  }
});
