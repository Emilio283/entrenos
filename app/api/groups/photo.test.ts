import sharp from "sharp";
import { beforeEach, expect, test, vi } from "vitest";
import type { State } from "@/lib/domain/types";
import { getSession } from "@/lib/session";
import { readFreshState, readState, updateState } from "@/lib/state";
import { deletePhoto, readPhoto, writePhoto } from "@/lib/storage";
import { GET as picture } from "./[group]/route";
import { GET, POST } from "./route";

vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/state", () => ({ HOME_GROUP: "entrenos", readState: vi.fn(), readFreshState: vi.fn(), updateState: vi.fn() }));
vi.mock("@/lib/storage", () => ({ deletePhoto: vi.fn(async () => {}), readPhoto: vi.fn(), writePhoto: vi.fn(async () => {}) }));

let state: State;
let email: string;
beforeEach(() => {
  vi.clearAllMocks();
  state = { people: [], groups: [], workouts: [] };
  email = "ana@example.test";
  vi.mocked(getSession).mockImplementation(async () => ({ email, state }));
  vi.mocked(readState).mockImplementation(async () => state);
  vi.mocked(readFreshState).mockImplementation(async () => state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
  vi.mocked(readPhoto).mockImplementation(async () => new Response("x").body!);
});

const jpeg = async () => new Blob([new Uint8Array(await sharp({ create: { width: 40, height: 40, channels: 3, background: "red" } }).jpeg().toBuffer())], { type: "image/jpeg" });
const upload = (photo: Blob, name = "Club") => {
  const body = new FormData();
  body.set("name", name);
  body.set("emails", "");
  body.set("photo", photo, "photo.jpg");
  return POST(new Request("https://example.test", { method: "POST", body }));
};
const preset = (photo: unknown) => POST(new Request("https://example.test", { method: "POST", body: JSON.stringify({ name: "Club", photo }) }));
const open = (group: string, photo: string) =>
  picture(new Request("https://example.test?photo=" + photo), { params: Promise.resolve({ group }) });

test("a group keeps one of the drawn photos, and nothing else that was sent", async () => {
  await preset("gym");
  expect((await (await GET()).json()).groups[0].photo).toBe("/tipos/gym.jpg");
  state = { people: [], groups: [], workouts: [] };
  expect((await preset("../secret")).status).toBe(200);
  expect(state.groups[0].photo).toBeUndefined();
});

test("only people in the group can open its own photo", async () => {
  const { id } = await (await upload(await jpeg())).json();
  const photo = state.groups[0].photo!;
  expect(writePhoto).toHaveBeenCalledWith("photos/" + photo + ".jpg", expect.anything());
  expect((await open(id, photo)).status).toBe(200);
  expect((await open(id, "another")).status).toBe(403);
  email = "stranger@example.test";
  expect((await open(id, photo)).status).toBe(403);
});

test("a refused group leaves no photo behind", async () => {
  expect((await upload(new Blob(["x"], { type: "image/jpeg" }))).status).toBe(400);
  await upload(await jpeg());
  expect((await upload(await jpeg())).status).toBe(400);
  expect(writePhoto).toHaveBeenCalledTimes(1);
  vi.mocked(updateState).mockRejectedValueOnce(new Error("offline"));
  await expect(upload(await jpeg(), "Other")).rejects.toThrow("offline");
  expect(deletePhoto).toHaveBeenCalledTimes(1);
  expect(state.groups).toHaveLength(1);
});
