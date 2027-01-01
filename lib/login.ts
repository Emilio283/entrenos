import "server-only";
import { markJoined } from "./access";
import { startSession } from "./session";
import { updateState } from "./state";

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

export async function login(email: string, path: string, origin: string) {
  await updateState((state) => markJoined(state, email));
  await startSession(email);
  return Response.redirect(new URL(path, origin), 303);
}

export function loginError(origin: string, error: unknown) {
  console.error("Sign-in failed:", error instanceof Error ? error.message : error);
  return Response.redirect(new URL("/?error=login", origin), 303);
}
