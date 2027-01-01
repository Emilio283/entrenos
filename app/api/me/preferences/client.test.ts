import { afterEach, expect, test, vi } from "vitest";
import { setPreferences } from "@/lib/client/preferences";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("patches only the selected preferences, including system theme", async () => {
  const send = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal("fetch", send);
  await setPreferences({ theme: null });
  expect(send).toHaveBeenCalledWith("/api/me/preferences", expect.objectContaining({
    method: "PATCH",
    body: JSON.stringify({ theme: null }),
  }));
});

test("reports a rejected preference change to the profile", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ error: "forbidden" }, { status: 403 }));
  await expect(setPreferences({ language: "en" })).rejects.toMatchObject({ code: "forbidden" });
});
