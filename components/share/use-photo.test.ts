import { expect, it, vi } from "vitest";
import { downloadPhoto, type usePhoto } from "./use-photo";

it("retries a failed download for the same photo", async () => {
  const fetch = vi.fn().mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(new Response(new Blob(["ok"], { type: "image/jpeg" })));
  vi.stubGlobal("fetch", fetch);
  let state: ReturnType<typeof usePhoto>;
  const stop = downloadPhoto("p", photo => { state = photo; });
  try {
    await vi.waitFor(() => expect(state?.retry).toBeDefined());
    state?.retry?.();
    await vi.waitFor(() => expect(state?.file).toBeInstanceOf(File));
    expect(fetch.mock.calls[1][0]).toBe(fetch.mock.calls[0][0]);
  } finally {
    stop();
    vi.unstubAllGlobals();
  }
});
