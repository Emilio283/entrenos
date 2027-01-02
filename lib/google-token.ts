import { limitName } from "@/lib/text/limits";
import "server-only";
import { createPublicKey, verify, type JsonWebKey } from "node:crypto";

function decode(part: string) {
  return JSON.parse(Buffer.from(part, "base64url").toString());
}

export async function verifiedIdentity(token: string, clientId: string, nonce: string) {
  const [header, payload, signature, extra] = token.split(".");
  if (!signature || extra !== undefined) throw new Error("Invalid token");
  const { alg, kid } = decode(header);
  if (alg !== "RS256" || typeof kid !== "string") throw new Error("Invalid key");
  const response = await fetch("https://www.googleapis.com/oauth2/v3/certs", {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Key lookup failed");
  const { keys }: { keys: (JsonWebKey & { kid: string })[] } = await response.json();
  const key = keys.find((item) => item.kid === kid && item.kty === "RSA");
  if (!key || !verify(
    "RSA-SHA256",
    Buffer.from(header + "." + payload),
    createPublicKey({ key, format: "jwk" }),
    Buffer.from(signature, "base64url"),
  )) throw new Error("Invalid signature");

  const claims = decode(payload);
  const now = Date.now() / 1000;
  if (
    !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss) ||
    claims.aud !== clientId ||
    (claims.azp !== undefined && claims.azp !== clientId) ||
    typeof claims.sub !== "string" || !claims.sub ||
    !Number.isFinite(claims.exp) || claims.exp <= now ||
    !Number.isFinite(claims.iat) || claims.iat > now + 60 ||
    claims.nonce !== nonce ||
    claims.email_verified !== true ||
    typeof claims.email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(claims.email)
  ) throw new Error("Invalid identity");
  return {
    email: String(claims.email).toLowerCase(),
    name: typeof claims.name === "string" ? limitName(claims.name) : undefined,
    picture: typeof claims.picture === "string" && claims.picture.startsWith("https://lh3.googleusercontent.com/")
      ? claims.picture.slice(0, 512) : undefined,
  };
}
