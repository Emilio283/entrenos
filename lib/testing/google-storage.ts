import { vi } from "vitest";

type File = { body: Uint8Array; generation: string; headers: Record<string, string> };
type Fault = { method: string; path: string; status?: number; stored?: boolean };

// Answers like Google: generations, 412, both kinds of 404, versions that stay until they are deleted by number.
export function fakeGoogle() {
  const files = new Map<string, File>();
  const kept: string[] = [];
  const faults: Fault[] = [];
  const calls: string[] = [];
  const google = { files, kept, faults, calls, down: false, bucket: true, signIn: true, delay: 0,
    json: (path: string) => JSON.parse(new TextDecoder().decode(files.get(path)?.body)) };
  let last = 1000;

  async function answer(method: string, url: URL, init: RequestInit) {
    if (!google.signIn) return Response.json({ error: "invalid_grant" }, { status: 400 });
    if (url.hostname === "sts.googleapis.com") return Response.json({ access_token: "token", expires_in: 3600 });
    const headers = new Headers(init.headers);
    const path = decodeURIComponent(url.pathname.split("/").slice(2).join("/"));
    calls.push(method + " " + path);
    if (google.delay) await new Promise(resolve => setTimeout(resolve, google.delay * Math.random()));
    if (google.down) return new Response(null, { status: 503 });
    if (headers.get("authorization") !== "Bearer token") return new Response(null, { status: 403 });
    if (!google.bucket) return new Response("<Error><Code>NoSuchBucket</Code></Error>", { status: 404 });
    const index = faults.findIndex(f => f.method === method && path.startsWith(f.path));
    const [fault] = index < 0 ? [] : faults.splice(index, 1);
    const fail = () => {
      if (!fault?.status) throw new TypeError("fetch failed");
      return new Response("<Error><Code>AccessDenied</Code><Message>No permission</Message></Error>", { status: fault.status });
    };
    if (fault && !fault.stored) return fail();
    const file = files.get(path);
    if (!path) return new Response(Array.from(files, ([key, { body }]) =>
      key.startsWith(url.searchParams.get("prefix") ?? "") ? `<Contents><Key>${key}</Key><Size>${body.length}</Size></Contents>` : "").join(""));
    if (method === "PUT") {
      if ((headers.get("x-goog-if-generation-match") ?? file?.generation) !== (file?.generation ?? "0"))
        return new Response(null, { status: 412 });
      const body = new Uint8Array(await new Response(init.body).arrayBuffer());
      if (file) kept.push(path);
      files.set(path, { body, generation: String(++last),
        headers: Object.fromEntries([...headers].filter(([key]) => key.startsWith("x-goog-meta-"))) });
      return fault ? fail() : new Response();
    }
    if (!file) return new Response(method === "HEAD" ? null : "<Error><Code>NoSuchKey</Code></Error>", { status: 404 });
    if (method === "DELETE") {
      const generation = url.searchParams.get("generation");
      if (generation && generation !== file.generation) return new Response(null, { status: 404 });
      if (!generation) kept.push(path);
      files.delete(path);
      return fault ? fail() : new Response(null, { status: 204 });
    }
    return new Response(method === "HEAD" ? null : new Uint8Array(file.body), {
      headers: { ...file.headers, "x-goog-generation": file.generation },
    });
  }

  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit = {}) => answer(init.method ?? "GET", new URL(url), init)));
  return google;
}
