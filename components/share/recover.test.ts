import { afterEach, expect, it, vi } from "vitest";
import { changeDestination } from "./also-share";

afterEach(() => vi.unstubAllGlobals());

it("recovers the remaining group after a committed removal loses its response, without a second write", async () => {
  const result = { source: "b", rows: [{ id: "a", shared: false }, { id: "b", shared: true }] };
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError())
    .mockResolvedValueOnce(Response.json({}, { status: 403 }))
    .mockResolvedValueOnce(Response.json(result));
  vi.stubGlobal("fetch", fetch);
  const data = await changeDestination("a", "w", ["a", "b"], "a", false);
  expect(data).toEqual(result);
  expect(fetch.mock.calls.map(([url, init]) => [url.split("/")[3], init.method ?? "GET"]))
    .toEqual([["a", "PUT"], ["a", "GET"], ["b", "GET"]]);
});
