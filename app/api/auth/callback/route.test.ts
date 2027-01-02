import { expect, test, vi } from "vitest";
import { GET } from "./route";
import { verifiedChange } from "@/lib/google";

const origin = "https://example.test";
const path = "/g/g/personas/a";
const email = "a@example.test";
const person = { id: "a", email };
const state = { people: [person, { id: "b", email: "taken@example.test" }] };
const change = { id: "a", email, step: "current" };
vi.mock("@/lib/access", () => ({ currentAccount: async () => ({ email, person, state }) }));
vi.mock("@/lib/google", () => ({
  verifiedChange: { write: vi.fn() },
  finishGoogle: async (url: URL) => ({ email: url.searchParams.get("email"), path, change }),
}));
vi.mock("@/lib/state", () => ({ updateState: async (fn: (s: typeof state) => unknown) => fn(state) }));
vi.mock("@/lib/login", () => ({ login: vi.fn(), loginError: vi.fn() }));

test("Google pauses at new address verification and a taken email returns to the same settings", async () => {
  const callback = (email: string) => GET(new Request(origin + "/api/auth/callback?email=" + email));
  expect((await callback(email)).headers.get("location")).toBe(origin + path + "#verify");
  expect(verifiedChange.write).toHaveBeenCalledWith(expect.objectContaining({ id: "a", email, path }));
  change.step = "new";
  expect((await callback("taken@example.test")).headers.get("location")).toBe(origin + path + "#taken");
  expect(person.email).toBe(email);
});
