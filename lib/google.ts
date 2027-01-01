import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { signedCookie } from "./signed-cookie";
import { verifiedIdentity } from "./google-token";

type Change = { id: string; email: string; step: "current" | "new" };
type Login = {
  invite?: string;
  change?: Change;
  state: string;
  nonce: string;
  verifier: string;
  redirect: string;
  path: string;
};

export const verifiedChange = signedCookie<{ id: string; email: string; path: string; version?: string }>("verified_change", 600);
const pending = signedCookie<Login>("login", 600);

export function returnPath(input: string | null) {
  if (!input?.startsWith("/") || input.startsWith("//") || input.includes("\\")) return "/";
  const base = "https://example.invalid";
  if (!URL.canParse(input, base)) return "/";
  const url = new URL(input, base);
  if (url.origin !== base || url.pathname.startsWith("//") || url.searchParams.has("invite")) return "/";
  return url.pathname + url.search + url.hash;
}

function credentials() {
  const client_id = process.env.GOOGLE_CLIENT_ID;
  const client_secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!client_id || !client_secret) throw new Error("Missing OAuth configuration");
  return { client_id, client_secret };
}

const random = () => randomBytes(32).toString("base64url");

export async function beginGoogle(origin: string, path: string | null, change?: Change, invite?: string) {
  const { client_id } = credentials();
  const login = {
    change, invite, state: random(),
    nonce: random(),
    verifier: random(),
    redirect: origin + "/api/auth/callback",
    path: returnPath(path),
  };
  await pending.write(login);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id,
    redirect_uri: login.redirect,
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
    state: login.state,
    nonce: login.nonce,
    code_challenge: createHash("sha256").update(login.verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return url;
}

export async function finishGoogle(callback: URL) {
  const login = await pending.read();
  await pending.clear();
  const code = callback.searchParams.get("code");
  if (
    !login || !code || callback.searchParams.get("state") !== login.state ||
    callback.origin + callback.pathname !== login.redirect
  ) throw new Error("Invalid callback");

  const client = credentials();
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      ...client,
      code,
      code_verifier: login.verifier,
      grant_type: "authorization_code",
      redirect_uri: login.redirect,
    }),
  });
  if (!response.ok) throw new Error("Code exchange failed");
  const token = await response.json();
  const profile = await verifiedIdentity(token.id_token, client.client_id, login.nonce);
  return { ...profile, path: login.path, change: login.change, invite: login.invite };
}
