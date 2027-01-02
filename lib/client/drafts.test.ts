import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearDrafts, draftKey, readDraft, storeDraft } from "./drafts";
import type { Draft } from "./workouts";

const key = draftKey("group", "me");
const draft: Draft = {
  id: "new", type: "gym", note: "Día dos", people: ["me", "friend"], once: false,
  photo: new Blob(["image"], { type: "image/jpeg" }),
};
const data = new Map<string, string>();
const storage = {
  get length() { return data.size; },
  key: (index: number) => [...data.keys()][index],
  getItem: (id: string) => data.get(id) ?? null,
  removeItem: (id: string) => data.delete(id),
  setItem: (id: string, value: string) => data.set(id, value),
};
const finish: (() => void)[] = [];
class Reader {
  result = "data:image/jpeg;base64,aW1hZ2U=";
  onloadend = () => {};
  abort = vi.fn();
  readAsDataURL(photo: Blob) {
    expect(photo).toBe(draft.photo);
    finish.push(() => this.onloadend());
  }
}

beforeEach(() => {
  vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("FileReader", Reader);
});
afterEach(() => {
  clearDrafts();
  vi.useRealTimers();
  data.clear();
  finish.length = 0;
  vi.unstubAllGlobals();
});

it("restores the selected type, companions, text and original JPEG for just one person and group", async () => {
  storeDraft(key, draft);
  const changed = { ...draft, note: "Más", type: "otro" };
  storeDraft(key, changed, draft);
  expect(finish).toHaveLength(1);
  finish[0]();
  const restored = readDraft(key)!;
  expect({ ...restored, photo: null }).toEqual({ ...changed, photo: null });
  expect(restored.photo?.type).toBe("image/jpeg");
  expect(await restored.photo?.text()).toBe("image");
  expect(readDraft(draftKey("group", "you"))).toBeUndefined();
  expect(readDraft(draftKey("other", "me"))).toBeUndefined();
});

it("uses one timer for the oldest group and then the next", () => {
  vi.useFakeTimers();
  const older = draftKey("older", "me");
  storeDraft(older, draft);
  finish[0]();
  vi.advanceTimersByTime(1000);
  storeDraft(key, { ...draft });
  finish[1]();
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(86400000 - 1000);
  expect([...data.keys()]).toEqual([key, key + ":photo"]);
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(1000);
  expect(data.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it("clears expired text and photo when a sleeping tab wakes before its timer runs", async () => {
  vi.useFakeTimers();
  const addEventListener = vi.fn();
  const page = { addEventListener, visibilityState: "hidden" };
  vi.stubGlobal("document", page);
  vi.resetModules();
  const client = await import("./drafts");
  client.storeDraft(key, draft);
  finish[0]();
  const drop = vi.fn();
  client.watchDraft(draft, drop);
  const changed = addEventListener.mock.calls.find(call => call[0] === "visibilitychange")![1];
  vi.setSystemTime(Date.now() + 86400001);
  changed();
  expect(data.size).toBe(2);
  page.visibilityState = "visible";
  changed();
  expect(data.size).toBe(0);
  expect(drop).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("expires every group's text and photo from the first write, even after edits", () => {
  vi.useFakeTimers();
  const start = Date.now();
  const other = draftKey("other", "me");
  storeDraft(key, draft);
  storeDraft(other, draft);
  finish[0]();
  vi.setSystemTime(start + 86400000 - 1);
  storeDraft(key, { ...draft, note: "edited" }, draft);
  const restored = readDraft(key)!;
  expect(restored.note).toBe("edited");
  vi.setSystemTime(start + 86400000);
  expect(readDraft(key)).toBeUndefined();
  finish[1]();
  storeDraft(key, { ...restored, note: "late edit" }, restored);
  expect(data.size).toBe(0);
});

it("purges undated and expired drafts and orphan photos on load", async () => {
  data.set(key, JSON.stringify({ ...draft, start: Date.now() - 86400001 }));
  data.set(key + ":photo", "old");
  data.set(draftKey("other", "me"), JSON.stringify(draft));
  data.set(draftKey("third", "me") + ":photo", "orphan");
  vi.stubGlobal("document", { addEventListener: vi.fn() });
  vi.resetModules();
  await import("./drafts");
  expect(data.size).toBe(0);
});

it.each(["before", "during", "after"])("one-time mode %s encoding leaves no photo in storage", timing => {
  if (timing !== "before") storeDraft(key, draft);
  if (timing === "after") finish[0]();
  storeDraft(key, { ...draft, once: true }, draft);
  if (timing === "before") expect(finish).toHaveLength(0);
  if (timing === "during") finish[0]();
  expect([...data.values()].join("")).not.toContain("data:image");
  expect(readDraft(key)).toEqual({ ...draft, once: true, photo: null });
});

it("clears pending photos on save or discard and all workout drafts on logout", () => {
  storeDraft(key, draft);
  storeDraft(key);
  finish[0]();
  expect(data.size).toBe(0);
  storage.setItem("share:g", "other");
  storeDraft(key, draft);
  storeDraft(draftKey("other", "me"), draft);
  finish[1]();
  clearDrafts();
  finish[2]();
  expect([...data.keys()]).toEqual(["share:g"]);
});

it("listens to the logout form without clearing drafts for unrelated forms", async () => {
  const addEventListener = vi.fn();
  class Form {
    constructor(readonly action: string) {}
    getAttribute() { return this.action; }
  }
  vi.stubGlobal("HTMLFormElement", Form);
  vi.stubGlobal("document", { addEventListener });
  vi.resetModules();
  await import("./workouts");
  const submit = addEventListener.mock.calls.find(call => call[0] === "submit")![1];
  storeDraft(key, { ...draft, once: true });
  submit({ target: new Form("/api/me/confirm") });
  expect(readDraft(key)?.id).toBe(draft.id);
  submit({ target: new Form("/api/auth/logout") });
  expect(readDraft(key)).toBeUndefined();
});

it("keeps text when the photo exceeds quota and tolerates unavailable storage", () => {
  vi.stubGlobal("sessionStorage", { ...storage, setItem(id: string, value: string) {
    if (value.startsWith("data:")) throw new Error("full");
    data.set(id, value);
  } });
  storeDraft(key, draft);
  finish[0]();
  expect(readDraft(key)).toEqual({ ...draft, photo: null });
  vi.stubGlobal("sessionStorage", undefined);
  expect(() => storeDraft(key, draft)).not.toThrow();
  expect(readDraft(key)).toBeUndefined();
  expect(() => storeDraft(key)).not.toThrow();
});

it("keeps the join target after reload even when the private photo cannot be restored", () => {
  const attempt = { target: "shared", date: "2027-01-01" };
  storeDraft(key, { ...draft, attempt });
  finish[0]();
  expect(readDraft(key)?.attempt).toEqual(attempt);
  storeDraft(key, { ...draft, attempt, once: true });
  expect(readDraft(key)?.attempt).toEqual({ ...attempt, missingPhoto: true });
  expect(readDraft(key)?.photo).toBeNull();
});
