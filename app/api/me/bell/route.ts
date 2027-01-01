import { currentAccount } from "@/lib/access";
import { groupsOf } from "@/lib/domain/visibility";
import { inbox, type Profile } from "@/lib/domain/responses";
import { updateState } from "@/lib/state";

async function bell(mark: boolean) {
  const account = await currentAccount();
  if (!account) return new Response(null, { status: 401 });
  const { state, email, person } = account;
  const forbidden = () => new Response(null, { status: 403 });
  if (!person || !groupsOf(state, email).length) return forbidden();
  const headers = { "Cache-Control": "private, no-store" };
  if (!mark) return Response.json(inbox(state, email, person.id), { headers });
  const at = new Date().toISOString();
  let snapshot: ReturnType<typeof inbox> | undefined;
  await updateState(current => {
    snapshot = undefined;
    const profile: Profile | undefined = current.people.find(p => p.id === person.id);
    if (profile?.email?.toLowerCase() !== email || !groupsOf(current, email).length) return current;
    snapshot = inbox(current, email, person.id);
    if ((profile.bellReadAt ?? "") >= at) return current;
    return { ...current, people: current.people.map(p => p === profile ? { ...p, bellReadAt: at } : p) };
  });
  return snapshot ? Response.json(snapshot, { headers }) : forbidden();
}

export function GET() { return bell(false); }
export function POST() { return bell(true); }
