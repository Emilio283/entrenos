import { afterEach, expect, it, vi } from "vitest";
import { saveResponse } from "./use-thread";

afterEach(() => vi.unstubAllGlobals());

const url = "/api/groups/g/workouts/p/";
const heart = { by: "me", kind: "heart" };
const other = { by: "other", kind: "heart" };

function replies(first: Response | Error, current: object) {
  const fetch = vi.fn();
  if (first instanceof Error) fetch.mockRejectedValueOnce(first);
  else fetch.mockResolvedValueOnce(first);
  fetch.mockResolvedValueOnce(Response.json(current));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

it.each(["heart", null])("recovers the stored reaction %s without another write", async kind => {
  const current = { reactions: kind ? [other, heart] : [other], count: 0 };
  const fetch = replies(new TypeError("lost"), current);
  const publish = vi.fn();
  expect(await saveResponse(url, "PUT", { kind }, "me", publish)).toBe(true);
  expect(publish).toHaveBeenCalledWith(current);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch).toHaveBeenLastCalledWith(url + "comments", { signal: undefined });
});

it("shows the actual reactions and reports a write that did not stick", async () => {
  const current = { reactions: [other], count: 0 };
  replies(new Response(null, { status: 503 }), current);
  const publish = vi.fn();
  await expect(saveResponse(url, "PUT", { kind: "heart" }, "me", publish)).rejects.toThrow();
  expect(publish).toHaveBeenCalledWith(current);
});

it.each([false, true])("reconciles a deleted comment, skipping undo only on a missing retry (%s)", async missing => {
  const current = { comments: [{ id: "kept" }], count: 1 };
  replies(missing ? new Response(null, { status: 404 }) : new Response("{"), current);
  const publish = vi.fn();
  expect(await saveResponse(url, "DELETE", { id: "mine" }, "me", publish)).toBe(missing ? "absent" : true);
  expect(publish).toHaveBeenCalledWith(current);
});

it.each([{ count: 1 }, { count: 1, comments: [{ id: "mine" }] }])("requires a readable thread with the comment gone", async current => {
  replies(new TypeError("lost"), current);
  await expect(saveResponse(url, "DELETE", { id: "mine" }, "me", vi.fn())).rejects.toThrow();
});

it("does not mask a permission refusal with a second request", async () => {
  const fetch = replies(new Response(null, { status: 403 }), { comments: [] });
  await expect(saveResponse(url, "DELETE", { id: "mine" }, "me", vi.fn())).rejects.toThrow();
  expect(fetch).toHaveBeenCalledOnce();
});
