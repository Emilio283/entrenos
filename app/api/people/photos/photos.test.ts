import { readFreshState, updateState } from "@/lib/state";
import sharp from "sharp";
import { beforeEach, expect, it, vi } from "vitest";
import { membersOf } from "@/lib/domain/visibility";
import type { State } from "@/lib/domain/types";
import { deletePhoto, writePhoto } from "@/lib/storage";
import { canRead, changePhoto, copyGooglePhoto, jpeg } from "./photos";

vi.mock("@/lib/storage", () => ({ deletePhoto: vi.fn(async () => {}), writePhoto: vi.fn(async () => {}) }));
vi.mock("@/lib/state", () => ({
  readState: vi.fn(async () => state), readFreshState: vi.fn(async () => state), updateState: vi.fn(async (change: (s: State) => State) => state = change(state)),
}));

let state: State;
const old = "/api/people/photos/old";
const email = "a@example.test";
const bytes = new ArrayBuffer(1);
beforeEach(() => {
  vi.clearAllMocks();
  state = {
    people: ["a","b","c"].map(id => ({
      id, email: id+"@example.test", photo: id === "a" ? old : null,
      language: null, theme: null, joined: false, messages: {},
    })),
    groups: ["one","two"].map(id => ({
      id, name: id, admins: [], types: [], people: ["a","b"].map(id => ({ id, name: id })),
    })),
    workouts: [],
  };
});

it("refuses writes for another identity and reads outside shared groups", async () => {
  await expect(changePhoto(email,"b",bytes,"one")).rejects.toThrow();
  expect(canRead(state,"c",old)).toBe(false);
  expect(canRead(state,"b",old)).toBe(true);
  expect(canRead(state,"b","/api/people/photos/missing")).toBe(false);
});

it("rechecks the selected group when committing the change", async () => {
  state.people[0].photo = null;
  await expect(changePhoto(email,"a",bytes,"removed")).rejects.toThrow();
  expect(state.people[0].photo).toBeNull();
});

it("does not replace a newer photo when a removal is undone", async () => {
  const newer = state.people[0].photo;
  await expect(changePhoto(email,"a",bytes,"one",false,true)).rejects.toThrow();
  expect(state.people[0].photo).toBe(newer);
  state.people[0].photo = null;
  expect(await changePhoto(email,"a",bytes,"one",false,true)).toBe(state.people[0].photo);
});

it("replaces the private file everywhere and removes it on reset", async () => {
  await changePhoto(email,"a",bytes,"one");
  const url = state.people[0].photo;
  expect(url).not.toBe(old);
  for (const group of state.groups) expect(membersOf(state,group.id)[0].photo).toBe(url);
  expect(deletePhoto).toHaveBeenCalledWith("photos/old.jpg");
  await changePhoto(email,"a",null,"one");
  expect(state.people[0].photo).toBeNull();
  expect(deletePhoto).toHaveBeenCalledTimes(2);
});

it("keeps the old photo on upload failure", async () => {
  vi.mocked(writePhoto).mockRejectedValueOnce(new Error("offline"));
  await expect(changePhoto(email,"a",bytes,"one")).rejects.toThrow("offline");
  expect(state.people[0].photo).toBe(old);
  expect(deletePhoto).not.toHaveBeenCalledWith("photos/old.jpg");
});

const source = sharp({create:{width:512,height:512,channels:3,background:"white"}});
it("requires a complete square 512 JPEG within the byte limit", async () => {
  const valid = await source.clone().jpeg().toBuffer();
  expect(await jpeg(valid)).toBeTruthy();
  expect(await jpeg(valid.subarray(0,200))).toBeNull();
  expect(await jpeg(await source.clone().resize(511).jpeg().toBuffer())).toBeNull();
  expect(await jpeg(await source.clone().png().toBuffer())).toBeNull();
  expect(await jpeg(Buffer.alloc(1048577))).toBeNull();
});

it("copies only from Google's image host on first login without a photo", async () => {
  const fetcher = vi.spyOn(globalThis,"fetch").mockResolvedValue(new Response(
    new Uint8Array(await source.clone().jpeg().toBuffer())
  ));
  try {
    const url = "https://lh3.googleusercontent.com/a/test";
    await copyGooglePhoto(email,url);
    state.people[0].photo = null;
    await copyGooglePhoto(email,url.replace(".com",".com.example.test"));
    await copyGooglePhoto(email,url.replace("https","http"));
    expect(fetcher).not.toHaveBeenCalled();
    await copyGooglePhoto(email,url);
    expect(state.people[0].photo).toMatch(/^\/api\/people\/photos\//);
    state.people[0].joined = true;
    await changePhoto(email,"a",null,"one");
    await copyGooglePhoto(email,url);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][1]?.redirect).toBe("error");
  } finally {
    fetcher.mockRestore();
  }
});

it("retries failed cleanup after committing a replacement", async () => {
  vi.mocked(deletePhoto).mockRejectedValueOnce(new Error("offline"));
  const updated = await changePhoto(email,"a",bytes,"one");
  expect(updated).toBe(state.people[0].photo);
  expect(deletePhoto).toHaveBeenCalledTimes(2);
  expect(deletePhoto).toHaveBeenLastCalledWith("photos/old.jpg");
});

it("keeps the result of a removal when cleanup remains unavailable", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(deletePhoto).mockRejectedValue(new Error("offline"));
  try {
    await expect(changePhoto(email,"a",null,"one")).resolves.toBeNull();
    expect(state.people[0].photo).toBeNull();
    expect(deletePhoto).toHaveBeenCalledTimes(3);
    expect(log).toHaveBeenCalledOnce();
  } finally {
    vi.mocked(deletePhoto).mockReset();
    log.mockRestore();
  }
});

it("revokes photo access when the viewer leaves the last shared group", () => {
  state.groups[0].people[1].left = true;
  expect(canRead(state, "b", old)).toBe(true);
  state.groups[1].people[1].left = true;
  expect(canRead(state, "b", old)).toBe(false);
});

it("does not grant photo access through deleted groups", () => {
  for (const group of state.groups) group.deleted = true;
  expect(canRead(state, "b", old)).toBe(false);
});

it("keeps former members' photos visible to current members in group history", () => {
  for (const group of state.groups) group.people[0].left = true;
  expect(canRead(state, "b", old)).toBe(true);
});

it.each(["one", null])("keeps a committed photo on retry in group %s", async group => {
  if (!group) state.people[0].photo = null;
  vi.mocked(updateState).mockImplementationOnce(async change => {
    state = change(state);
    return state = change(state);
  });
  const url = await changePhoto(email, "a", bytes, group);
  expect(state.people[0].photo).toBe(url);
  expect(deletePhoto).toHaveBeenCalledTimes(group ? 1 : 0);
  if (group) expect(deletePhoto).toHaveBeenCalledWith("photos/old.jpg");
});

it.each(["stored", "rejected", "unreadable"])("checks the profile after a failed write (%s)", async outcome => {
  const error = new Error("lost answer");
  vi.mocked(updateState).mockImplementationOnce(async change => {
    if (outcome === "stored") state = change(state);
    throw error;
  });
  if (outcome === "unreadable") vi.mocked(readFreshState).mockRejectedValueOnce(new Error("offline"));
  await expect(changePhoto(email, "a", bytes, "one")).rejects.toBe(error);
  expect(readFreshState).toHaveBeenCalledTimes(1);
  expect(deletePhoto).toHaveBeenCalledTimes(outcome === "rejected" ? 1 : 0);
  if (outcome === "rejected") expect(deletePhoto).toHaveBeenCalledWith(vi.mocked(writePhoto).mock.calls[0][0]);
});
