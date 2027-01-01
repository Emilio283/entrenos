import "@/lib/testing/cookies";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { beforeEach, expect, test, vi } from "vitest";
import { startSession } from "@/lib/session";
import { readState, updateState } from "@/lib/state";
import { GET } from "@/app/api/groups/[group]/route";
import { changeType } from "./type-action";

beforeEach(() => {
  const dir = mkdtempSync(tmpdir() + "/types-");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", dir);
  vi.stubEnv("SESSION_SECRET", crypto.randomUUID());
  return () => {
    rmSync(dir, { recursive: true });
    vi.unstubAllEnvs();
  };
});

test("only admins can upload, only current members can read and replacements invalidate old URLs", async () => {
  const { people: [a, b] } = await updateState(state => ({
    ...state, people: state.people.map(person => ({ ...person, email: person.id, name: person.id })),
    groups: state.groups.map(group => ({ ...group, admins: [state.people[0].id] })),
  }));
  const upload = new FormData();
  const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } }).jpeg().toBuffer();
  upload.set("photo", new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }));
  const save = () => changeType("entrenos", { action: "save", id: "gym" }, upload);
  const read = (id: string) => GET(new Request("https://example.test/api/groups/entrenos?photo=" + id),
    { params: Promise.resolve({ group: "entrenos" }) });
  await startSession(b.id);
  expect((await save()).error).toBe("forbidden");
  await startSession(a.id);
  expect((await save()).id).toBe("gym");
  const id = (await readState()).groups[0].types[0].photo!;
  await startSession(b.id);
  expect((await read(id)).headers.get("content-type")).toBe("image/jpeg");
  await updateState(s => ({ ...s, groups: s.groups.map(group => ({ ...group,
    people: group.people.map(person => person.id === b.id ? { ...person, left: true } : person),
  })) }));
  expect((await read(id)).status).toBe(403);
  await startSession(a.id);
  expect((await save()).id).toBe("gym");
  expect((await read(id)).status).toBe(403);
});
