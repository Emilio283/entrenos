import "@/lib/testing/cookies";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readPhoto, writePhoto } from "@/lib/storage";
import type { State } from "@/lib/domain/types";
import { GET } from "./[photo]/route";
import { DELETE, PUT } from "./route";

const origin = "https://example.test";
const url = origin + "/api/people/photos?group=g&person=a";
const email = "a@example.test";
let state: State;
vi.mock("@/lib/session", () => ({
  identity: async () => ({ email, state, person: state.people[0] }),
  sessionFor: () => ({ email, state }),
}));
vi.mock("@/lib/access", () => ({
  memberRoute: (_: string, run: (access: object) => unknown) => run({ state, me: state.people[0], group: state.groups[0] }),
}));
vi.mock("@/lib/storage", () => ({ readPhoto: vi.fn(), writePhoto: vi.fn(), deletePhoto: vi.fn() }));
vi.mock("@/lib/state", () => ({
  updateState: async (change: (s: State) => State) => state = change(state),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SESSION_SECRET", crypto.randomUUID());
  state = {
    people: [{ id: "a", email, photo: "/api/people/photos/old", joined: true, language: null, theme: null, messages: {} }],
    groups: [{ id: "g", name: "Gym", admins: [], types: [], people: [{ id: "a", name: "Ana" }] }],
    workouts: [],
  };
});
afterEach(() => vi.unstubAllEnvs());

function image(width: number, height = width) {
  return sharp({ create: { width, height, channels: 3, background: "orange" } });
}

function upload(bytes: Buffer, undo = true) {
  const headers = new Headers({ origin, "Content-Type": "image/jpeg" });
  if (undo) headers.set("If-None-Match", "*");
  return PUT(new Request(url, { method: "PUT", headers, body: new Uint8Array(bytes) }));
}

async function remove(bytes: Buffer) {
  vi.mocked(readPhoto).mockResolvedValueOnce(new Response(new Uint8Array(bytes)).body);
  const response = await GET(new Request(origin + "/api/people/photos/old?undo=1"), { params: Promise.resolve({ photo: "old" }) });
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
  expect((await DELETE(new Request(url, { method: "DELETE", headers: { origin } }))).status).toBe(200);
}

it.each([128, 288, 512])("restores the exact %i px portrait without recompression", async size => {
  const bytes = await image(size).jpeg({ quality: 78 }).toBuffer();
  await remove(bytes);
  expect((await upload(bytes)).status).toBe(200);
  expect(Buffer.from(vi.mocked(writePhoto).mock.calls[0][1])).toEqual(bytes);
});

it("rejects smaller uploads even with the undo header or a different original", async () => {
  const bytes = await image(288).jpeg().toBuffer();
  await remove(bytes);
  expect((await upload(bytes, false)).status).toBe(400);
  expect((await upload(await image(128).jpeg().toBuffer())).status).toBe(400);
  expect(writePhoto).not.toHaveBeenCalled();
});

it.each(["rectangle", "oversized", "png", "truncated"])("rejects a %s original even on undo", async kind => {
  const bytes = kind === "rectangle" ? await image(288, 128).jpeg().toBuffer()
    : kind === "oversized" ? await image(513).jpeg().toBuffer()
    : kind === "png" ? await image(128).png().toBuffer()
    : (await image(288).jpeg().toBuffer()).subarray(0, -100);
  await remove(bytes);
  expect((await upload(bytes)).status).toBe(400);
  expect(writePhoto).not.toHaveBeenCalled();
});

it("limits undo requests to one MiB", async () => {
  expect((await upload(Buffer.alloc(1048577))).status).toBe(413);
});
