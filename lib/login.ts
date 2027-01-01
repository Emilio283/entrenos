import "server-only";
import { groupsOf } from "./domain/visibility";
import { startSession } from "./session";
import { readState } from "./state";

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

export async function login(email: string, path: string, origin: string, name?: string, picture?: string) {
  const state = await readState();
  const person = state.people.find(p => p.email?.toLowerCase() === email);
  await startSession(email, { id: person?.id, name, picture, version: person?.version ?? "" });
  if (person && !person.name && groupsOf(state, email).length && path !== "/")
    path = "/?returnTo=" + encodeURIComponent(path);
  return Response.redirect(new URL(path, origin), 303);
}

export function loginError(origin: string, error: unknown) {
  console.error("Sign-in failed:", error instanceof Error ? error.message : error);
  return Response.redirect(new URL("/?error=login", origin), 303);
}
