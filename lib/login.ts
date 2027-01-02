import "server-only";
import type { State } from "./domain/types";
import { findInvitation, respond } from "./domain/invitations";
import { groupsOf, hasInvitation } from "./domain/visibility";
import { startSession } from "./session";
import { readState, updateState } from "./state";

export function localAccounts() {
  if (process.env.NODE_ENV !== "development" || !process.env.LOCAL_DATA_DIR) return [];
  return [
    ...Array.from({ length: 12 }, (_, index) => "sample-" + index + "@example.test"),
    "guest@example.test",
  ];
}

export function formOrigin(request: Request) {
  const { origin } = new URL(request.url);
  return request.headers.get("origin") === origin ? origin : null;
}

export async function login(email: string, path: string, origin: string, name?: string, picture?: string, invite?: string, updated?: State) {
  const state = invite ? await updateState(current => {
    const found = findInvitation(current, invite, email);
    return found?.person.name ? respond(current, invite, email, "accept") : current;
  }) : updated ?? await readState();
  const linked = invite && findInvitation(state, invite, email);
  const joined = invite && groupsOf(state, email).find(g => g.people.some(m => m.accepted === invite));
  if (joined) path = "/g/" + encodeURIComponent(joined.id) + "?welcome=1";
  else if (invite) path = linked ? "/" : "/?invite=" + encodeURIComponent(invite) + "&tried=1";
  const person = state.people.find(p => p.email?.toLowerCase() === email);
  await startSession(email, { invite: linked ? invite : undefined, id: person?.id, name, picture, version: person?.version ?? "" });
  if (!invite && person && !person.name && (groupsOf(state, email).length || hasInvitation(state, email)) && path !== "/")
    path = "/?returnTo=" + encodeURIComponent(path);
  return Response.redirect(new URL(path, origin), 303);
}

export function loginError(origin: string, error: unknown) {
  console.error("Sign-in failed:", error instanceof Error ? error.message : error);
  return Response.redirect(new URL("/?error=login", origin), 303);
}
