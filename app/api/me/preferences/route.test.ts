import { jar } from "@/lib/testing/cookies";
import { beforeEach, expect, test, vi } from "vitest";
import { currentAccount } from "@/lib/access";
import { savePreferences } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { PATCH } from "./route";

vi.mock("@/lib/access", () => ({ currentAccount: vi.fn() }));
const write = vi.hoisted(() => vi.fn(async () => Response.json({})));
vi.mock("../../groups/[group]/people/write", () => ({ write }));

const empty: State = { people: [], groups: [], workouts: [] };
const email = "new@example.test";
const person = { id: "new", email, photo: null, joined: true, language: null, theme: null, messages: {} };
const send = (body: unknown) => PATCH(new Request("https://example.test", { method: "PATCH", body: JSON.stringify(body) }));
beforeEach(() => { write.mockClear(); });

test("an account without a person keeps its language and theme on the device", async () => {
  vi.mocked(currentAccount).mockResolvedValue({ email, state: empty, person: undefined });
  expect((await send({ language: "en" })).status).toBe(200);
  expect((await send({ theme: "dark" })).status).toBe(200);
  expect(Object.fromEntries(jar)).toEqual({ language: "en", theme: "dark" });
  await send({ language: null });
  expect(Object.fromEntries(jar)).toEqual({ theme: "dark" });
  for (const body of [{ theme: "pink" }, { name: "Ari" }, {}, null]) expect((await send(body)).status).toBe(400);
  expect(write).not.toHaveBeenCalled();
});

test("a person without a group saves only language and theme", async () => {
  const state = { ...empty, people: [person] };
  vi.mocked(currentAccount).mockResolvedValue({ email, state, person });
  await send({ theme: "dark" });
  expect(write).toHaveBeenCalledWith(expect.anything(), savePreferences);
  expect(savePreferences(state, email, { theme: "dark", language: "en" }).people[0]).toMatchObject({ theme: "dark", language: "en" });
  for (const fields of [{ name: "Ari" }, { group: "g", muted: true }]) expect(() => savePreferences(state, email, fields)).toThrow("forbidden");
});
