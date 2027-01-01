import "server-only";
import { signedCookie } from "./signed-cookie";

const session = signedCookie<{ email: string }>("session", 90 * 86400);

export const getSession = session.read;
export const endSession = session.clear;

export function startSession(email: string) {
  return session.write({ email: email.trim().toLowerCase() });
}
