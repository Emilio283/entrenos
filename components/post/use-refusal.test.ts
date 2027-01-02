import { expect, test } from "vitest";
import { RequestError, requestError } from "@/lib/client/workouts";
import { text } from "@/lib/text";
import { refusal } from "./use-refusal";

test.each([
  [404, "unavailable", "workoutGone"],
  [403, "left_group", "leftGroup"],
  [400, "type_removed", "typeRemoved"],
  [403, "forbidden", "saveRefused"],
] as const)("explains %s %s in both languages", async (status, error, key) => {
  expect(refusal(await requestError(Response.json({ error }, { status })))).toBe(key);
  for (const t of [text.es, text.en]) expect(t[key].split(" ").length).toBeLessThanOrEqual(6);
});

test("only missing answers and server errors leave the connection message", async () => {
  expect(refusal(new RequestError("network"))).toBeUndefined();
  expect(refusal(new TypeError("fetch failed"))).toBeUndefined();
  expect(refusal(await requestError(Response.json({ error: "unavailable" }, { status: 503 })))).toBeUndefined();
  expect(refusal(await requestError(new Response(null, { status: 409 })))).toBe("saveRefused");
});
