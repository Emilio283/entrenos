import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "entrenos_session";
const MAX_AGE = 400 * 24 * 60 * 60; // The longest browsers allow.

const sign = (pin: string) => createHmac("sha256", pin).update("entrenos-session-v1").digest("hex");

/** The cookie derives from the shared PIN, so changing APP_PIN signs everyone out. */
function expectedToken() {
  const pin = process.env.APP_PIN;
  if (!pin) throw new Error("APP_PIN is not set");
  return sign(pin);
}

function matches(token: string) {
  const expected = Buffer.from(expectedToken());
  const received = Buffer.from(token);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function hasAccess() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token !== undefined && matches(token);
}

/** Returns whether the PIN was right; if so, remembers this device. */
export async function signIn(pin: string) {
  const token = sign(pin);
  if (!matches(token)) return false;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: Boolean(process.env.VERCEL),
    sameSite: "lax",
    maxAge: MAX_AGE,
    path: "/",
  });
  return true;
}

export const unauthorized = () => Response.json({ error: "PIN required" }, { status: 401 });
