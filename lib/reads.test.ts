import "./testing/cookies";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { get, put } from "@vercel/blob";
import { POST as attach } from "@/app/g/[group]/hoy/attach/route";
import { GET as portrait } from "@/app/api/people/photos/[photo]/route";
import { GET as typePhoto } from "@/app/api/groups/[group]/route";
import TodayPage from "@/app/g/[group]/hoy/page";
import { GET as groups } from "@/app/api/groups/route";
import { GET as photo } from "@/app/api/photos/[photo]/route";
import { POST as open } from "@/app/api/photos/[photo]/open/route";
import { currentAccount } from "./access";
import { endSession, startSession } from "./session";
import { readState, updateState } from "./state";
import { editWorkout } from "./domain/workouts";
import type { State } from "./domain/types";

vi.mock("@/components/day/screen", () => ({ Day: () => null }));
vi.mock("@vercel/blob", () => ({ get: vi.fn(), put: vi.fn(), del: vi.fn(async () => {}) }));

let renderCache: Map<unknown, unknown> | undefined;
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  cache: (load: () => unknown) => () => {
    if (!renderCache) return load();
    if (!renderCache.has(load)) renderCache.set(load, load());
    return renderCache.get(load);
  },
}));

let state: State;
const path = "dev/state.json";
const request = new Request("https://example.test/api/photos/photo");
const context = { params: Promise.resolve({ photo: "photo" }) };
const immutable = "private, max-age=31536000, immutable";

beforeEach(async () => {
  vi.stubEnv("SESSION_SECRET", crypto.randomUUID());
  vi.stubEnv("VERCEL_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", "");
  const people = ["a", "b"].map(id => ({ id, name: id, email: id, joined: true,
    theme: null, language: null, photo: null, messages: {} }));
  state = {
    people, groups: [{ id: "g", name: "Group", admins: [], types: [], people }],
    workouts: [{ id: "w", date: "2026-12-31", createdAt: "", people: ["a"], createdBy: "a",
      shares: [{ group: "g", by: "a" }], type: "gym", notes: [],
      photos: [{ id: "photo", by: "a", once: false, seenBy: ["b"] }] }],
  };
  vi.mocked(get).mockImplementation(async key => ({
    statusCode: 200, blob: { etag: "1" },
    stream: new Response(key === path ? JSON.stringify(state) : "jpeg").body,
  }) as Awaited<ReturnType<typeof get>>);
  vi.mocked(put).mockImplementation(async (_, body) => {
    state = JSON.parse(String(body));
    return {} as Awaited<ReturnType<typeof put>>;
  });
  await startSession("b");
});

afterEach(() => {
  renderCache = undefined;
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

test("Hoy and layout share one state read per render and see a subsequent edit", async () => {
  const page = async () => {
    renderCache = new Map();
    try {
      const [, account] = await Promise.all([
        TodayPage({ params: Promise.resolve({ group: "g" }) }), currentAccount(), readState(),
      ]);
      return account;
    } finally {
      renderCache = undefined;
    }
  };
  expect((await page())?.state.groups[0].name).toBe("Group");
  expect(get).toHaveBeenCalledTimes(1);
  await updateState(s => ({ ...s, groups: [{ ...s.groups[0], name: "Changed" }] }));
  expect((await page())?.state.groups[0].name).toBe("Changed");
  expect(get).toHaveBeenCalledTimes(3);
  expect(get).toHaveBeenCalledWith(path, { access: "private", useCache: false });
});

test("the groups API reads state once and never shares it across requests", async () => {
  expect((await groups()).status).toBe(200);
  expect(get).toHaveBeenCalledTimes(1);
  state.groups[0].people = [];
  expect((await groups()).status).toBe(403);
  expect(get).toHaveBeenCalledTimes(2);
});

test("an ordinary photo reads state and the file once, then rejects a former member or signed-out viewer", async () => {
  const result = await photo(request, context);
  expect(get).toHaveBeenCalledTimes(2);
  expect(get).toHaveBeenCalledWith("dev/photos/photo.jpg", { access: "private", useCache: true });
  expect(result.headers.get("Cache-Control")).toBe(immutable);
  expect(result.headers.get("Vary")).toBe("Cookie");
  state.groups[0].people[1].left = true;
  const denied = await photo(request, context);
  expect(denied.status).toBe(403);
  expect(denied.headers.get("Cache-Control")).toContain("no-store");
  await endSession();
  const out = await photo(request, context);
  expect(out.status).toBe(401);
  expect(out.headers.get("Cache-Control")).toContain("no-store");
  expect(get).toHaveBeenCalledTimes(3);
});

test("an editable photo and subsequent one-time opens never use either cache", async () => {
  await startSession("a");
  state.workouts[0].photos[0].seenBy = [];
  const editable = await photo(request, context);
  expect(editable.headers.get("Cache-Control")).toContain("no-store");
  state.workouts = editWorkout(state.workouts, "w", "a", { once: true });
  expect((await photo(request, context)).status).toBe(403);
  for (const id of ["a", "b"]) {
    await startSession(id);
    const result = await open(request, context);
    expect(result.status).toBe(200);
    expect(result.headers.get("Cache-Control")).toContain("no-store");
  }
  expect(vi.mocked(get).mock.calls.every(([, options]) => options.useCache === false)).toBe(true);
});

test("the attachment guard and workout handler share the same verified account", async () => {
  const invalid = new Request("https://example.test/g/g/hoy/attach?person=b&post=w", { method: "POST" });
  expect((await attach(invalid, { params: Promise.resolve({ group: "g" }) })).status).toBe(400);
  expect(get).toHaveBeenCalledTimes(1);
});

test("portrait and type requests authorize once before reading immutable files", async () => {
  state.people[0].photo = "/api/people/photos/portrait";
  state.groups[0].types.push({ id: "gym", name: null, shown: true, photo: "type" });
  const responses = [
    await portrait(request, { params: Promise.resolve({ photo: "portrait" }) }),
    await typePhoto(new Request("https://example.test/api/groups/g?photo=type"), { params: Promise.resolve({ group: "g" }) }),
  ];
  for (const result of responses) {
    expect(result.status).toBe(200);
    expect(result.headers.get("Cache-Control")).toBe(immutable);
    expect(result.headers.get("Vary")).toBe("Cookie");
  }
  expect(get).toHaveBeenCalledTimes(4);
  for (const id of ["portrait", "type"]) {
    expect(get).toHaveBeenCalledWith(`dev/photos/${id}.jpg`, { access: "private", useCache: true });
  }
});

test("a first view is cacheable only after the privacy setting is locked", async () => {
  state.workouts[0].photos[0].seenBy = [];
  const result = await photo(request, context);
  expect(state.workouts[0].photos[0].seenBy).toEqual(["b"]);
  expect(get).toHaveBeenCalledTimes(3);
  expect(result.headers.get("Cache-Control")).toBe(immutable);
  expect(() => editWorkout(state.workouts, "w", "a", { once: true })).toThrow("seen");
});
