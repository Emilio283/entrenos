import "./testing/cookies";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { beginGoogle, finishGoogle, returnPath } from "./google";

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
  const login = await beginGoogle(origin, "/?group=entrenos");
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
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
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
