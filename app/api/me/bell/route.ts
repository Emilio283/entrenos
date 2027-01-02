import { currentAccount } from "@/lib/access";
import { groupsOf, hasInvitation } from "@/lib/domain/visibility";
import type { State } from "@/lib/domain/types";
import { inbox } from "@/lib/domain/responses";
import { updateState } from "@/lib/state";

function available(state: State, email: string) {
  return state.people.some(p => p.email?.toLowerCase() === email && p.name) ||
    groupsOf(state, email).length > 0 || hasInvitation(state, email);
}

const nothing: ReturnType<typeof inbox> = { unread: 0, groups: [], rows: [], invitations: [], entries: [], corrections: [], read: "" };

async function bell(mark: boolean) {
  const account = await currentAccount();
  if (!account) return new Response(null, { status: 401 });
  const { state, email, person } = account;
  const headers = { "Cache-Control": "private, no-store" };
  if (!person || !available(state, email)) return Response.json(nothing, { headers });
  if (!mark) {
    const { unread, invitations, entries } = inbox(state, email, person.id);
    return Response.json({ unread, invitations: invitations.length ? invitations : undefined,
      newEntry: entries.some(e => e.unread) || undefined }, { headers });
  }
  const at = new Date().toISOString();
  let snapshot: ReturnType<typeof inbox> | undefined;
  await updateState(current => {
    snapshot = undefined;
    const profile = current.people.find(p => p.id === person.id);
    if (profile?.email?.toLowerCase() !== email || !available(current, email)) return current;
    const bellDeferred: Record<string, string> = {};
    snapshot = inbox(current, email, person.id, bellDeferred);
    const bellReadAt = profile.bellReadAt && profile.bellReadAt > at ? profile.bellReadAt : at;
    const pending = new Set(snapshot.invitations.filter(i => !i.deferred).map(i => i.id));
    const groups = pending.size ? current.groups.map(group => group.invitations?.some(i => pending.has(i.id))
      ? { ...group, invitations: group.invitations.map(i => pending.has(i.id) ? { ...i, deferred: true } : i) }
      : group) : current.groups;
    return { ...current, groups, people: current.people.map(p => p === profile ? { ...p, bellReadAt, bellDeferred } : p) };
  });
  return Response.json(snapshot ?? nothing, { headers });
}

export function GET() { return bell(false); }
export function POST() { return bell(true); }
