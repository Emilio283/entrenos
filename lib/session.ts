import "server-only";
import { headers } from "next/headers";
import { createHmac } from "node:crypto";
import { cache } from "react";
import { signedCookie } from "./signed-cookie";
import { readState } from "./state";
import { groupsOf, hasInvitation } from "./domain/visibility";

type Identity = { invite?: string; email: string; id?: string; name?: string; picture?: string; version?: string };
const session = signedCookie<Identity>("session", 90 * 86400);
export const endSession = session.clear;
// Temporary, only for app/api/storage while the state cannot be read.
export const cookieEmail = async () => (await session.read())?.email;

export function pageAccount(email?: string) {
  if (!email) return "";
  return createHmac("sha256", process.env.SESSION_SECRET ?? "")
    .update("page-account:" + email.trim().toLowerCase()).digest("base64url");
}

export const identity = cache(async () => {
  const value = await session.read();
  if (!value) return null;
  const expected = (await headers()).get("x-page-account");
  if (expected && expected !== pageAccount(value.email)) return null;
  const state = await readState();
  const person = state.people.find(p => p.email?.toLowerCase() === value.email);
  const version = value.version ?? "";
  if ((person?.version ?? "") !== version || (value.id && person?.id !== value.id)) return null;
  return { ...value, version, state, person };
});

export function sessionFor(user: Awaited<ReturnType<typeof identity>>) {
  if (!user || (user.person && !user.person.name &&
    (groupsOf(user.state, user.email).length || hasInvitation(user.state, user.email)))) return null;
  return { email: user.email, state: user.state };
}

export async function getSession() {
  return sessionFor(await identity());
}

export function startSession(email: string, profile?: Omit<Identity, "email">) {
  return session.write({ ...profile, email: email.trim().toLowerCase() });
}
