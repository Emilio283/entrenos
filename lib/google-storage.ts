import "server-only";
import { getVercelOidcToken } from "@vercel/oidc";

const provider = "//iam.googleapis.com/projects/869191717134/locations/global/workloadIdentityPools/vercel/providers/vercel";
const bucket = "https://storage.googleapis.com/entrenos-519520-data/";

export type Stored = { bytes: ArrayBuffer; generation: string; writes: string[] };

const pause = (attempt: number) =>
  new Promise(resolve => setTimeout(resolve, Math.min(2000, 100 * 2 ** attempt) * (0.5 + Math.random())));

let token: { value: string; expires: number } | undefined;

export async function accessToken() {
  if (token && token.expires > Date.now()) return token.value;
  const response = await fetch("https://sts.googleapis.com/v1/token", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
      audience: provider,
      scope: "https://www.googleapis.com/auth/cloud-platform",
      requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
      subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
      subjectToken: await getVercelOidcToken({ audience: "https:" + provider }),
    }),
  });
  if (!response.ok) throw new Error(`Google sign-in failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  const { access_token, expires_in } = await response.json();
  token = { value: access_token, expires: Date.now() + (expires_in - 300) * 1000 };
  return token.value;
}

async function send(method: string, path: string, headers?: Record<string, string>, body?: BodyInit) {
  const response = await fetch(bucket + path, {
    method,
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: { ...headers, Authorization: "Bearer " + await accessToken() },
  });
  if (response.status === 401) token = undefined;
  // Read here, so that a slow phone never holds the connection to Google open.
  return { status: response.status, headers: response.headers, bytes: await response.arrayBuffer() };
}

const transient = (status: number) => status === 401 || status === 408 || status === 429 || status >= 500;
function failure(method: string, status: number, bytes?: ArrayBuffer) {
  // Google explains itself in XML.
  const reason = new TextDecoder().decode(bytes).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
  return new Error(`Google storage ${method} failed: ${status} ${reason}`.trim());
}

// Only for requests that may safely run twice.
async function repeat(method: string, path: string, headers?: Record<string, string>, body?: BodyInit) {
  for (let attempt = 0; ; attempt++) {
    const result = await send(method, path, headers, body).catch((error: unknown) => {
      if (attempt >= 3) throw error;
    });
    if (result && (attempt >= 3 || !transient(result.status))) return result;
    await pause(attempt);
  }
}

export async function readObject(path: string): Promise<Stored | null> {
  const { status, headers, bytes } = await repeat("GET", path);
  // A missing bucket is also a 404, and must never look like a missing file.
  if (status === 404 && new TextDecoder().decode(bytes).includes("<Code>NoSuchKey</Code>")) return null;
  const generation = headers.get("x-goog-generation");
  if (status !== 200 || !generation) throw failure("GET", status, bytes);
  return { bytes, generation, writes: headers.get("x-goog-meta-writes")?.split(",") ?? [] };
}

// False means: read again. Somebody else was faster, or nobody knows whether this write was stored.
export async function replaceObject(path: string, json: string, generation: string, writes: string[]) {
  const result = await send("PUT", path, {
    "Content-Type": "application/json",
    "x-goog-if-generation-match": generation,
    // The latest saves by name, so that a retry recognises its own even if somebody saved after it.
    "x-goog-meta-writes": writes.slice(0, 20).join(","),
  }, json).catch(() => null);
  if (result?.status === 200) return true;
  if (!result || result.status === 412 || transient(result.status)) return false;
  throw failure("PUT", result.status, result.bytes);
}

export async function createObject(path: string, bytes: BodyInit, type = "image/jpeg") {
  const { status, bytes: answer } = await repeat("PUT", path, {
    "Content-Type": type,
    "x-goog-if-generation-match": "0",
  }, bytes);
  // These names are never used twice, so "exists already" is an earlier try of this same write.
  if (status !== 200 && status !== 412) throw failure("PUT", status, answer);
}

// The bucket keeps old versions. Only deleting the exact version removes a photo for good.
export async function deleteObject(path: string) {
  const { status, headers } = await repeat("HEAD", path);
  if (status === 404) return;
  const generation = headers.get("x-goog-generation");
  if (status !== 200 || !generation) throw failure("HEAD", status);
  const result = await repeat("DELETE", path + "?generation=" + generation);
  if (result.status !== 204 && result.status !== 404) throw failure("DELETE", result.status, result.bytes);
}

export async function listObjects(prefix: string) {
  const { status, bytes } = await repeat("GET", "?list-type=2&max-keys=1000&prefix=" + prefix);
  const xml = new TextDecoder().decode(bytes);
  if (status !== 200 || xml.includes("<IsTruncated>true")) throw failure("LIST", status, bytes);
  return new Map(Array.from(xml.matchAll(/<Key>([^<]+)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>/g), ([, key, size]) => [key, +size]));
}

export { pause };
