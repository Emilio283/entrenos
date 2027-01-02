import { beforeEach, expect, test, vi } from "vitest";
import { existsSync } from "node:fs";
import { PEOPLE } from "@/lib/data";
import type { State } from "@/lib/domain/types";
import { GET } from "./route";

let state: State;
let viewer: string | null;
vi.mock("@/lib/session", async original => ({
  ...await original<typeof import("@/lib/session")>(),
  identity: async () => viewer ? { state, person: state.people.find(p => p.id === viewer), email: viewer + "@example.test" } : null,
}));
vi.mock("@/lib/access", () => ({
  bootstrapAdmin: (group: string, email: string) => group === "one" && email === "creator@example.test",
}));

beforeEach(() => {
  viewer = "member";
  state = {
    people: [...PEOPLE.map(p => p.id), "member", "outsider", "invited"].map(id => ({
      id, name: id === "invited" ? undefined : id, email: id + "@example.test", photo: "/api/people/photos/" + id,
      joined: id !== "invited", language: null, theme: null, messages: {},
    })),
    groups: [{
      id: "one", name: "One", admins: [], types: [],
      people: [...PEOPLE.map(p => p.id), "member"].map(id => ({ id, name: id })),
      invitations: [{ person: "invited", name: "Guest", id: "inv", email: "invited@example.test", at: "" }],
    }],
    workouts: [],
  };
});

const get = (photo: string) => GET(new Request("https://example.test"), { params: Promise.resolve({ photo }) });

test("originals are private and leave no public files", async () => {
  expect(existsSync("public/fotos/grupo.jpg")).toBe(false);
  for (const { id } of PEOPLE) {
    expect(existsSync("public/fotos/" + id + ".jpg")).toBe(false);
    const result = await get(id);
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    expect(result.headers.get("vary")).toBe("Cookie");
    expect(result.headers.get("content-type")).toBe("image/jpeg");
    await result.body?.cancel();
  }
});

test("missing, anonymous, outside and invitation-only requests all get the same refusal", async () => {
  const missing = await get("unknown");
  expect(missing.status).toBe(404);
  expect(missing.headers.get("cache-control")).toContain("no-store");
  for (viewer of [null, "outsider", "invited"]) {
    const result = await get(PEOPLE[0].id);
    expect(result.status).toBe(missing.status);
    expect([...result.headers]).toEqual([...missing.headers]);
    expect(await result.text()).toBe("");
  }
  state.people[0].photo = null;
  state.people.at(-1)!.photo = "/api/people/photos/" + PEOPLE[0].id;
  expect((await get(PEOPLE[0].id)).status).toBe(404);
});

test("replacing a bundled portrait revokes its URL", async () => {
  state.people[0].photo = "/api/people/photos/new";
  expect((await get(PEOPLE[0].id)).status).toBe(404);
});

test("a linked person who has not entered yet sees only their own original", async () => {
  viewer = PEOPLE[0].id;
  state.people[0].joined = false;
  state.people[0].name = undefined;
  const own = await get(PEOPLE[0].id);
  expect(own.status).toBe(200);
  await own.body?.cancel();
  expect((await get(PEOPLE[1].id)).status).toBe(404);
});

test("the creator sees the originals while setting up the group, and no longer once it has another admin", async () => {
  viewer = "creator";
  for (const { id } of PEOPLE) {
    const result = await get(id);
    expect(result.status).toBe(200);
    await result.body?.cancel();
  }
  viewer = "stranger";
  expect((await get(PEOPLE[0].id)).status).toBe(404);
  viewer = "creator";
  state.groups[0].admins = ["member"];
  expect((await get(PEOPLE[0].id)).status).toBe(404);
});

test("who left stays visible to the group, but no longer sees the others", async () => {
  state.groups[0].people[0].left = true;
  const result = await get(PEOPLE[0].id);
  expect(result.status).toBe(200);
  await result.body?.cancel();
  viewer = PEOPLE[0].id;
  expect((await get(PEOPLE[1].id)).status).toBe(404);
});
