import type { Person, State } from "@/lib/domain/types";
import { groupsOf, workoutsIn } from "@/lib/domain/visibility";
import { countFor } from "@/lib/domain/workouts";

export function canReject(state: State, owner: Person) {
  return !owner.name && (!owner.joined || !!owner.correction) &&
    !state.groups.some(g => g.admins.includes(owner.id));
}

export function invitation(state: State, email: string, path: string) {
  let url = new URL(path, "https://example.invalid");
  for (let i = 0; i < 4 && url.searchParams.has("returnTo"); i++) {
    const next = url.searchParams.get("returnTo")!;
    if (!next.startsWith("/") || next.startsWith("//")) return;
    url = new URL(next, url);
  }
  if (url.searchParams.has("returnTo")) return;
  const linked = url.searchParams.get("group") ?? url.searchParams.get("grupo") ?? url.pathname.match(/^\/g\/([^/]+)/)?.[1];
  const person = state.people.find(p => p.email?.toLowerCase() === email);
  if (!person) return;
  const groups = groupsOf(state, email).map(({ id, name }) => ({ id, name, count: countFor(workoutsIn(state, id), person.id) }));
  return linked === undefined ? groups.toSorted((a, b) => b.count - a.count)[0] : groups.find(g => g.id === linked);
}
