import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
vi.mock("@vercel/oidc", () => ({ getVercelOidcToken: async () => "jwt" }));
type F = { body: Uint8Array; tag: string; meta?: Record<string, string> };
const blob = new Map<string, F>(), gcs = new Map<string, F>();
type Cut = { at: number; stored: boolean; forever: boolean };
let n = 0, cut: Cut | null = null, dead = false, gen = 1, token = true, names: string[] = [], hook: ((name: string) => unknown) | null = null;
const txt = (f?: F) => f && new TextDecoder().decode(f.body);
const bad = (status: number, code: string) => Response.json({ error: { code, message: code } }, { status });
async function serve(url: URL, init: RequestInit): Promise<Response> {
  const h = new Headers(init.headers), method = init.method ?? "GET";
  const body = init.body ? new Uint8Array(await new Response(init.body).arrayBuffer()) : new Uint8Array();
  if (url.hostname === "sts.googleapis.com") return token ? Response.json({ access_token: "t", expires_in: 3600 }) : Response.json({ error: "invalid_grant" }, { status: 400 });
  if (url.hostname === "storage.googleapis.com") {
    const key = decodeURIComponent(url.pathname.split("/").slice(2).join("/")), f = gcs.get(key);
    if (!key) return new Response([...gcs].filter(([k]) => k.startsWith(url.searchParams.get("prefix") ?? "")).map(([k, v]) => `<Contents><Key>${k}</Key><Size>${v.body.length}</Size></Contents>`).join(""));
    if (method === "PUT") { const m = h.get("x-goog-if-generation-match"); if (m !== null && m !== (f?.tag ?? "0")) return new Response(null, { status: 412 }); gcs.set(key, { body, tag: String(++gen), meta: Object.fromEntries([...h].filter(([k]) => k.startsWith("x-goog-meta-"))) }); return new Response(); }
    if (!f) return new Response(method === "HEAD" ? null : "<Code>NoSuchKey</Code>", { status: 404 });
    if (method === "DELETE") { gcs.delete(key); return new Response(null, { status: 204 }); }
    return new Response(method === "HEAD" ? null : f.body.slice(), { headers: { "x-goog-generation": f.tag, ...f.meta } });
  }
  if (url.hostname.endsWith("blob.vercel-storage.com")) { const f = blob.get(decodeURIComponent(url.pathname.slice(1))); return f ? new Response(f.body.slice(), { headers: { etag: "W/" + f.tag, "content-length": String(f.body.length) } }) : new Response(null, { status: 404 }); }
  if (method === "GET") return Response.json({ hasMore: false, blobs: [...blob].filter(([k]) => k.startsWith("photos/")).map(([k, v]) => ({ pathname: k, size: v.body.length, url: k, downloadUrl: k, uploadedAt: new Date(), etag: v.tag })) });
  const key = url.searchParams.get("pathname")!, f = blob.get(key), m = h.get("x-if-match");
  if (m && m !== f?.tag) return bad(412, "precondition_failed");
  if (f && h.get("x-allow-overwrite") !== "1") return bad(400, "bad_request");
  const tag = `"${createHash("md5").update(body).update(String(++gen)).digest("hex")}"`; blob.set(key, { body, tag }); return Response.json({ url: key, pathname: key, etag: tag });
}
async function net(input: RequestInfo | URL, init: RequestInit = {}) {
  if (dead) throw new TypeError("fetch failed");
  const url = new URL(String(input)), at = n++, name = (init.method ?? "GET") + " " + (url.hostname.startsWith("storage.g") ? "google" + url.pathname.replace("/entrenos-519520-data", "") : url.hostname.startsWith("sts") ? "token" : "blob " + (url.searchParams.get("pathname") ?? url.pathname));
  names.push(name.replace(/test-[\w-]+/, "test"));
  if (cut?.at === at) { const { stored, forever } = cut; if (stored) await serve(url, init); if (forever) dead = true; throw new TypeError("fetch failed"); }
  const r = await serve(url, init); await hook?.(name); return r;
}
const put = (k: string, v: string) => blob.set(k, { body: new TextEncoder().encode(v), tag: `"${++gen}"` });
type D = { names: string[] };
const load = async () => { vi.resetModules(); return { ...await import("./storage"), ...await import("./storage-move") }; };
type App = Awaited<ReturnType<typeof load>>;
const add = (a: App, name: string) => a.updateDocument<D>("state.json", async () => ({ names: ["FRESH"] }), s => ({ names: [...s.names, name] }));
const read = (a: App) => a.readDocument<D>("state.json", { names: ["EMPTY"] });
function reset() { blob.clear(); gcs.clear(); n = 0; cut = null; dead = false; token = true; names = []; hook = null; put("state.json", JSON.stringify({ names: ["old", "pic1", "pic2"] })); put("photos/pic1.jpg", "one"); put("photos/pic2.jpg", "two"); put("photos/gone.jpg", "x"); }
beforeEach(() => { vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("VERCEL_ENV", "production"); vi.stubEnv("LOCAL_DATA_DIR", ""); vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_x_y"); vi.stubEnv("VERCEL_BLOB_RETRIES", "2"); vi.stubGlobal("fetch", net); vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void) => setImmediate(run)) as never); reset(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
vi.setConfig({ testTimeout: 60000 });
const out = (s: string) => process.stdout.write("   " + s + "\n");
const count = (d: D, x: string) => d.names.filter(y => y === x).length;
// Runs `job` once per request and kind of cut, then looks at the result with a restarted app.
async function everywhere(title: string, prepare: (a: App) => Promise<unknown>, job: (a: App) => Promise<unknown>, check: (a: App, ok: boolean, c: Cut) => Promise<string | null>) {
  let a = await load(); await prepare(a); a = await load(); n = 0; names = []; await job(a); const total = n, list = names.slice(); const wrong: string[] = []; let runs = 0;
  for (let at = 0; at < total; at++) for (const stored of [false, true]) for (const forever of [false, true]) {
    reset(); a = await load(); await prepare(a); a = await load(); n = 0; const c = { at, stored, forever }; cut = c; const ok = await job(a).then(() => true, () => false); cut = null; dead = false; runs++;
    const problem = await check(await load(), ok, c).catch(e => "throws " + String(e.message).slice(0, 70)); if (problem) wrong.push(`${list[at]} ${stored ? "stored" : "not stored"}, ${forever ? "crash" : "answer lost"}: ${problem}`);
  }
  out(`${title}: ${total} requests, ${runs} cuts, ${wrong.length} wrong`); wrong.forEach(w => out("  - " + w)); return wrong;
}
const good = async (a: App, ok: boolean, c: Cut) => { const d = await read(a); if (count(d, "FRESH") || count(d, "EMPTY") || !count(d, "old")) return "old data missing"; if (count(d, "new") > 1) return "twice"; if (ok && !count(d, "new")) return "said saved, is not"; if (!c.forever && !ok) return "one lost answer made it fail"; const e = await add(a, "next"); return count(e, "old") === 1 && count(e, "next") === 1 && count(e, "new") === count(d, "new") ? null : "the next save is wrong " + e.names; };
test("first save", async () => { expect(await everywhere("first save", async () => {}, a => add(a, "new"), good)).toEqual([]); });
test("later save", async () => { expect(await everywhere("later save", a => add(a, "x"), a => add(a, "new"), good)).toEqual([]); });
test("copy the photos", async () => { expect(await everywhere("copy", a => add(a, "x"), a => a.copyPhotos(), async a => { await a.copyPhotos(); const r = await a.comparePhotos(); return r.missing.length || r.different || gcs.has("photos/gone.jpg") ? JSON.stringify(r) : null; })).toEqual([]); });
test("way back", async () => { expect(await everywhere("way back", async a => { await add(a, "x"); await a.copyPhotos(); await a.writePhoto("photos/pic3.jpg", new TextEncoder().encode("three").buffer as ArrayBuffer); await add(a, "pic3"); }, a => a.moveBack(), async (a, ok) => {
  const b = JSON.parse(txt(blob.get("state.json"))!), g = JSON.parse(txt(gcs.get("state.json"))!); const inBlob = !b.moved && count(b, "pic3") === 1, live = !g.moved;
  if (ok) return inBlob && !live && blob.has("photos/pic3.jpg") ? null : "said done, is not";
  if (live && inBlob) return "both open";
  if (live) { await a.moveBack(); const again = JSON.parse(txt(blob.get("state.json"))!); return count(again, "pic3") === 1 ? null : "second try wrong"; }
  if (inBlob) return null;
  const retry = await a.moveBack().then(() => "says done", e => "refuses: " + e.message); const after = JSON.parse(txt(blob.get("state.json"))!); if (retry === "says done" && count(after.names ? after : { names: [] }, "pic3") === 1 && JSON.parse(txt(gcs.get("state.json"))!).moved && blob.has("photos/pic3.jpg")) return null; return `both sides closed; second try ${retry}, Blob then has ${after.moved ? "a sealed file" : "the data"}${after.state?.state ? ", nested twice" : ""}`; })).toEqual([]); });
test("delete a photo", async () => { expect(await everywhere("delete photo", async a => { await add(a, "x"); await a.copyPhotos(); }, a => a.deletePhoto("photos/pic1.jpg"), async a => { await a.deletePhoto("photos/pic1.jpg"); return gcs.has("photos/pic1.jpg") ? "still there" : null; })).toEqual([]); });
test("deleted photo can still be read from Blob", async () => { const a = await load(); await add(a, "x"); await a.copyPhotos(); await a.deletePhoto("photos/pic1.jpg"); expect(await a.readPhoto("photos/pic1.jpg")).toBeNull(); });
test("import answer lost, then the state is lost: never the old data", async () => { let a = await load(); await add(a, "probe"); const at = names.indexOf("PUT google/state.json"); reset(); a = await load(); cut = { at, stored: true, forever: false }; await add(a, "new"); cut = null; out("marker there: " + gcs.has("moved.txt")); gcs.delete("state.json"); await expect(read(await load())).rejects.toThrow(); });
test("my answer is lost and somebody else saves in between", async () => { const a = await load(), b = await load(); await add(a, "x"); await read(a); let once = true; n = 0; names = []; await add(a, "probe"); const at = names.lastIndexOf("PUT google/state.json"); n = 0; cut = { at, stored: true, forever: false }; const real = globalThis.fetch; vi.stubGlobal("fetch", async (i: RequestInfo, o: RequestInit) => { try { return await real(i, o); } catch (e) { if (once) { once = false; cut = null; await add(b, "other"); } throw e; } }); await add(a, "new"); const d = await read(a); out("in between: " + d.names); expect(count(d, "new")).toBe(1); });
for (const when of ["before the first save", "after the seal", "after the move"]) test("token refused " + when, async () => { let a = await load(); if (when === "after the move") await add(a, "x"); if (when === "after the seal") { hook = name => { if (name === "PUT blob state.json") { token = false; dead = true; } }; await add(a, "lost").catch(() => {}); hook = null; dead = false; } token = false; const was = txt(blob.get("state.json")); a = await load(); const r = await read(a).then(d => "reads " + d.names, e => e.message), w = await add(a, "new").then(() => "saved", e => e.message), p = await a.readPhoto("photos/pic1.jpg").then(() => "photo", e => e.message); out(`token refused ${when}: read "${r.slice(0, 60)}", save "${w.slice(0, 40)}", photo "${p.slice(0, 40)}"`); expect(r).toMatch(/Google sign-in failed/); expect(w).not.toBe("saved"); expect(txt(blob.get("state.json"))).toBe(was); token = true; const d = await add(await load(), "later"); expect(count(d, "old")).toBe(1); expect(count(d, "later")).toBe(1); });

const refuse = () => { token = false; };
test("cancel after the import, newer save in Google, Google refuses", async () => { let a = await load(); await add(a, "first"); await add(a, "newer"); refuse(); a = await load(); const r = await a.cancelMove().then(() => "cancelled", (e: Error) => e.message); const b = JSON.parse(txt(blob.get("state.json"))!); out(`cancel with newer data in Google: ${r}; Blob open: ${!b.moved}; Blob has ${b.names}; Google has ${JSON.parse(txt(gcs.get("state.json"))!).names}`); expect(b.moved).toBeDefined(); });
test("cancel when Google never had the state", async () => { let a = await load(); hook = name => { if (name === "PUT blob state.json") dead = true; }; await add(a, "lost").catch(() => {}); hook = null; dead = false; refuse(); a = await load(); await a.cancelMove(); const b = JSON.parse(txt(blob.get("state.json"))!); expect(b.names).toEqual(["old", "pic1", "pic2"]); token = true; const d = await add(await load(), "again"); expect(d.names).toEqual(["old", "pic1", "pic2", "again"]); });
test("way back, new photo in the old version, move again", async () => { let a = await load(); await add(a, "x"); await a.copyPhotos(); await a.moveBack(); const b = JSON.parse(txt(blob.get("state.json"))!); put("state.json", JSON.stringify({ names: [...b.names, "pic9"] })); put("photos/pic9.jpg", "nine"); gcs.delete("state.json"); gcs.delete("moved.txt"); a = await load(); await add(a, "y"); const r = await a.readPhoto("photos/pic9.jpg"); out("second move, steps as written: new photo " + (r ? "shown" : "MISSING until the copy") + ", markers left " + [...gcs.keys()].filter(k => k.endsWith(".txt"))); await a.copyPhotos(); expect(await a.readPhoto("photos/pic9.jpg")).not.toBeNull(); expect(r).not.toBeNull(); });
test("go on with Google after a half way back", async () => { const wrong = await everywhere("half way back, then Google again", async a => { await add(a, "x"); await a.copyPhotos(); }, a => a.moveBack(), async a => { const b = JSON.parse(txt(blob.get("state.json"))!); const r = await a.stayWithGoogle().then(() => "ok", (e: Error) => e.message); const g = JSON.parse(txt(gcs.get("state.json"))!); if (!b.moved) return g.moved ? null : "both open"; if (g.moved) return "still closed: " + r; const d = await add(a, "z"); return count(d, "x") === 1 && count(d, "z") === 1 ? null : "wrong"; }); expect(wrong).toEqual([]); });
