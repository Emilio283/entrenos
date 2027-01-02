import "./testing/cookies";
import { addPeople, createGroup } from "./domain/groups";
import { PATCH as editMember } from "@/app/api/groups/[group]/people/[id]/route";
import { invitation } from "@/app/api/me/confirm/invitation";
import { sharePath } from "@/components/groups/share-invitation";
import { findInvitation, withdraw } from "./domain/invitations";
import { groupsOf, workoutsIn } from "./domain/visibility";
import { POST as answer } from "@/app/api/me/invitations/route";
import { POST as confirm } from "@/app/api/me/confirm/route";
import sharp from "sharp";
import { GET } from "@/app/api/auth/callback/route";
import { getSession, startSession } from "./session";
import type { State } from "./domain/types";

import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { beginGoogle, finishGoogle, returnPath } from "./google";

let state: State;
vi.mock("./state", () => ({
  HOME_GROUP: "entrenos",
  readState: async () => state,
  updateState: async (change: (input: State) => State) => state = change(state),
}));
vi.mock("./storage", () => ({ writePhoto: vi.fn() }));

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const key = { ...publicKey.export({ format: "jwk" }), kid: "test", alg: "RS256" };
const origin = "https://example.test";
const exchange = vi.fn();
let callback: URL;
let claims: Record<string, unknown>;

function encode(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

beforeEach(async () => {
  vi.stubEnv("SESSION_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("GOOGLE_CLIENT_ID", "client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", randomBytes(32).toString("hex"));
  await prepare();
});

async function prepare(invite?: string, path = "/?group=entrenos", change?: Parameters<typeof beginGoogle>[2]) {
  const login = await beginGoogle(origin, path, change, invite);
  const params = login.searchParams;
  callback = new URL(params.get("redirect_uri")!);
  callback.searchParams.set("state", params.get("state")!);
  callback.searchParams.set("code", "example");
  claims = {
    iss: "https://accounts.google.com",
    aud: "client",
    nonce: params.get("nonce"),
    email: "A@example.test",
    email_verified: true,
    sub: "123",
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 300,
  };
  exchange.mockImplementation((url: string, options: RequestInit) => {
    if (url === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({ keys: [key] });
    expect(url).toBe("https://oauth2.googleapis.com/token");
    const verifier = new URLSearchParams(String(options.body)).get("code_verifier")!;
    expect(createHash("sha256").update(verifier).digest("base64url")).toBe(params.get("code_challenge"));
    const input = encode({ alg: "RS256", kid: key.kid }) + "." + encode(claims);
    const signature = sign("RSA-SHA256", Buffer.from(input), privateKey);
    return Response.json({ id_token: input + "." + signature.toString("base64url") });
  });
  vi.stubGlobal("fetch", exchange);
}

test("a legacy member shares a group link after address assignment and keeps all 48 workouts", async () => {
  const admin = "owner@example.test";
  const email = "a@example.test";
  state = createGroup({ groups: [], people: [], workouts: [] }, admin, "Home", "entrenos", "owner");
  state.people[0].name = "Owner";
  state.people.push({ id: "ana", email: null, joined: false, language: null, theme: null, messages: {}, photo: null });
  state.groups[0].people.push({ id: "ana", name: "Ana" });
  state.workouts = Array.from({ length: 48 }, (_, index) => ({
    id: String(index), date: "2026-01-01", createdAt: "2026-01-01T12:00:00Z", type: "gym",
    people: ["ana"], createdBy: "ana", photos: [], notes: [], shares: [{ group: "entrenos", by: "ana" }],
  }));
  const workouts = structuredClone(state.workouts);
  await startSession(admin, { id: "owner" });
  const saved = await editMember(new Request(origin + "/api/groups/entrenos/people/ana", {
    method: "PATCH", body: JSON.stringify({ originalEmail: null, name: "Ana", email }),
  }), { params: Promise.resolve({ group: "entrenos", id: "ana" }) });
  expect((await saved.json()).share).toBe("ana");
  expect(state.groups[0].invitations).toBeUndefined();
  const link = sharePath(state.groups[0].id);
  expect(link).toBe("/?group=entrenos");
  state = createGroup(state, admin, "Other", "other", "unused");
  state = addPeople(state, state.groups.find(group => group.id === "other")!, admin, email, "unused");
  await prepare(undefined, link);
  const login = await GET(new Request(callback));
  const path = new URL(login.headers.get("location")!).searchParams.get("returnTo")!;
  expect(path).toBe(link);
  expect(invitation(state, email, path)?.count).toBe(48);
  const profile = await confirm(new Request(origin + "/api/me/confirm", { method: "POST", headers: { origin },
    body: new URLSearchParams({ id: "ana", name: "Ana", returnTo: path }) }));
  expect(profile.headers.get("location")).toBe(origin + link);
  expect(workoutsIn(state, "entrenos")).toHaveLength(48);
  expect(state.workouts).toEqual(workouts);
  expect(state.people.filter(p => p.email === email)).toHaveLength(1);
  expect(state.groups.find(group => group.id === "entrenos")!.people.filter(m => m.id === "ana")).toHaveLength(1);
  await prepare(undefined, "/");
  await GET(new Request(callback));
  expect(groupsOf(state, email).map(g => g.id)).toEqual(["entrenos"]);
  expect(state.groups.find(group => group.id === "other")!.invitations).toHaveLength(1);
});

test("changing a verified address moves pending invitations and invalidates old links", async () => {
  const admin = "owner@example.test";
  const email = "a@example.test";
  state = createGroup({ groups: [], people: [], workouts: [] }, email, "Home", "home", "a");
  state.people[0].name = "Ana";
  state = createGroup(state, admin, "Other", "other", "owner");
  state = addPeople(state, state.groups.find(group => group.id === "other")!, admin, email, "unused");
  const old = state.groups.find(group => group.id === "other")!.invitations![0];
  old.deferred = true;
  await startSession(email, { id: "a" });
  await prepare(undefined, "/", { id: "a", email, step: "new" });
  claims.email = "next@example.test";
  await GET(new Request(callback));
  const moved = state.groups.find(group => group.id === "other")!.invitations![0];
  expect(moved).toMatchObject({ person: "a", email: claims.email, deferred: true, by: "owner" });
  expect(moved.id).not.toBe(old.id);
  expect(findInvitation(state, old.id)).toBeUndefined();
  expect(findInvitation(state, moved.id, email)).toBeUndefined();
  expect(findInvitation(state, moved.id, "next@example.test")?.group.id).toBe("other");
  expect(groupsOf(state, "next@example.test").map(g => g.id)).toEqual(["home"]);
});

test.each(["direct", "link", "withdraw before callback", "withdraw before confirmation", "wrong"])(
  "invitation through Google: %s", async mode => {
    const admin = "admin@example.test";
    const email = "a@example.test";
    state = createGroup({ groups: [], people: [], workouts: [] }, admin, "Group", "entrenos", "admin");
    state = addPeople(state, state.groups[0], admin, email, "guest");
    const key = state.groups[0].invitations![0].id;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 1000);
    if (mode !== "direct") await prepare(key);
    if (mode === "wrong") claims.email = "other@example.test";
    if (mode === "withdraw before callback") state = withdraw(state, key, admin);
    await GET(new Request(callback));
    expect(groupsOf(state, email)).toHaveLength(0);
    if (mode === "withdraw before confirmation") state = withdraw(state, key, admin);
    const response = await confirm(new Request(origin + "/api/me/confirm", { method: "POST", headers: { origin },
      body: new URLSearchParams({ id: "guest-0", name: "Guest", returnTo: "/?group=entrenos" }) }));
    expect(groupsOf(state, email)).toHaveLength(mode === "link" ? 1 : 0);
    if (mode === "link") {
      expect(response.headers.get("location")).toBe(origin + "/g/entrenos?welcome=1");
      expect(state.groups[0].people[1].joinedAt).toBe(new Date().toISOString());
    }
    if (mode === "direct") {
      expect(response.headers.get("location")).toBe(origin + "/");
      expect(response.status).toBe(303);
      expect(state.people[1].name).toBe("Guest");
      await prepare();
      await GET(new Request(callback));
      expect(groupsOf(state, email)).toHaveLength(0);
      vi.setSystemTime(Date.now() + 1000);
      await prepare(key);
      expect((await GET(new Request(callback))).headers.get("location")).toBe(origin + "/g/entrenos?welcome=1");
      expect(groupsOf(state, email)).toHaveLength(1);
      expect(state.groups[0].people[1].joinedAt).toBe(new Date().toISOString());
    }
  });

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test.each([true, false])("opening a link while signed in, profile complete: %s", async complete => {
  const admin = "admin@example.test";
  const email = "a@example.test";
  state = createGroup({ groups: [], people: [], workouts: [] }, admin, "Other", "other", "admin");
  state = addPeople(state, state.groups[0], admin, email, "guest");
  const id = state.groups[0].invitations![0].id;
  if (complete) Object.assign(state.people[1], { name: "Guest", joined: true });
  await GET(new Request(callback));
  expect(groupsOf(state, email)).toEqual([]);
  const open = await answer(new Request(origin + "/api/me/invitations", {
    method: "POST", headers: { origin }, body: JSON.stringify({ id, action: complete ? "accept" : "link" }),
  }));
  expect(await open.json()).toEqual(complete ? { group: "other" } : { profile: true });
  if (!complete) {
    expect(groupsOf(state, email)).toEqual([]);
    await confirm(new Request(origin + "/api/me/confirm", { method: "POST", headers: { origin },
      body: new URLSearchParams({ id: "guest-0", name: "Guest", returnTo: "/" }) }));
  }
  expect(groupsOf(state, email).map(g => g.id)).toEqual(["other"]);
});

test("a redirect target cannot turn ordinary sign-in into an invitation link", async () => {
  expect(returnPath("/?invite=example")).toBe("/");
  expect(returnPath("/?%69nvite=example&tried=1")).toBe("/");
});

test("rejecting a legacy profile clears invitations for the released address", async () => {
  const email = "a@example.test";
  const admin = "admin@example.test";
  state = createGroup({ groups: [], people: [], workouts: [] }, admin, "Other", "other", "admin");
  state = addPeople(state, state.groups[0], admin, email, "guest");
  state.groups.push({ id: "entrenos", name: "Home", admins: [], types: [], people: [{ id: "guest-0", name: "Guest" }] });
  await GET(new Request(callback));
  await confirm(new Request(origin + "/api/me/confirm", { method: "POST", headers: { origin },
    body: new URLSearchParams({ id: "guest-0", reject: "1", returnTo: "/?group=entrenos" }) }));
  expect(state.people[1].email).toBeNull();
  expect(state.groups[0].invitations).toEqual([]);
  state = addPeople(state, state.groups[0], admin, email, "again");
  expect(state.groups[0].invitations).toHaveLength(1);
});

test("requests access to the Google profile picture", async () => {
  const url = await beginGoogle(origin, null);
  expect(url.searchParams.get("scope")?.split(" ")).toContain("profile");
});

test("exchanges a PKCE code once and accepts a verified Google identity", async () => {
  expect(await finishGoogle(callback)).toEqual({ email: "a@example.test", path: "/?group=entrenos" });
  await expect(finishGoogle(callback)).rejects.toThrow();
});

test("rejects mismatched state before exchange", async () => {
  callback.searchParams.set("state", "wrong");
  await expect(finishGoogle(callback)).rejects.toThrow();
  expect(exchange).not.toHaveBeenCalled();
});

test.each([
  { nonce: "wrong" }, { email_verified: false }, { email_verified: "true" },
  { aud: "other" }, { iss: "other" }, { exp: 0 },
])("rejects invalid claims %o", async (change) => {
  Object.assign(claims, change);
  await expect(finishGoogle(callback)).rejects.toThrow();
});

test("rejects an invalid ID token signature", async () => {
  exchange.mockReturnValueOnce(Response.json({
    id_token: encode({ alg: "RS256", kid: "test" }) + "." + encode(claims) + ".invalid",
  }));
  await expect(finishGoogle(callback)).rejects.toThrow();
});

test.each(["https://else.test", "//else.test", "/\\else.test", "/a/..//else.test", "javascript:x"])(
  "refuses external return path %s",
  (input) => expect(returnPath(input)).toBe("/"),
);

test("a callback on another origin cannot use the pending login", async () => {
  callback.hostname = "outside.test";
  await expect(finishGoogle(callback)).rejects.toThrow();
  expect(exchange).not.toHaveBeenCalled();
});

test.each([true, false])("first login succeeds with picture available: %s", async available => {
  const email = "a@example.test";
  state = {
    people: [{ id: "a", email, photo: null, joined: false, messages: {}, language: null, theme: null }],
    groups: [{ id: "entrenos", name: "G", admins: [], types: [], people: [{ id: "a", name: "A" }] }],
    workouts: [],
  };
  claims.picture = "https://lh3.googleusercontent.com/a/test";
  const fetchToken = exchange.getMockImplementation()!;
  const image = await sharp({ create: { width: 64, height: 64, channels: 3, background: "white" } }).jpeg().toBuffer();
  exchange.mockImplementation((url, options) => {
    if (String(url) !== claims.picture) return fetchToken(url, options);
    if (!available) throw new Error("offline");
    return new Response(new Uint8Array(image));
  });
  const response = await GET(new Request(callback));
  expect(new URL(response.headers.get("location")!).searchParams.get("returnTo")).toBe("/?group=entrenos");
  expect(await getSession()).toBeNull();
  const accepted = await confirm(new Request(origin + "/api/me/confirm", { method: "POST", headers: { origin },
    body: new URLSearchParams({ id: "a", name: "A", returnTo: "/?group=entrenos" }) }));
  expect(accepted.status).toBe(303);
  expect(await getSession()).toMatchObject({ email });
  expect(state.people[0].joined).toBe(true);
  expect(state.people[0].photo).toEqual(available ? expect.stringMatching(/^\/api\/people\/photos\//) : null);
  expect(exchange.mock.calls.filter(([url]) => String(url) === claims.picture)).toHaveLength(1);
});
