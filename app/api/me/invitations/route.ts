import { remember, receipt } from "@/app/g/[group]/admin/changes";
import { bootstrapAdmin } from "@/lib/access";
import { GroupError } from "@/lib/domain/groups";
import { findInvitation, respond, withdraw } from "@/lib/domain/invitations";
import type { State } from "@/lib/domain/types";
import { groupsOf } from "@/lib/domain/visibility";
import { formOrigin } from "@/lib/login";
import { identity, startSession } from "@/lib/session";
import { HOME_GROUP, updateState } from "@/lib/state";

function acceptedGroup(state: State, email: string, person: string | undefined, id: string) {
  return groupsOf(state, email).find(g => g.people.some(m => m.id === person && !m.left && m.accepted === id))?.id;
}

export async function GET(request: Request) {
  const user = await identity();
  if (!user?.person) return new Response(null, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return new Response(null, { status: 400 });
  const { state, email, person } = user;
  const found = findInvitation(state, id, email);
  const group = acceptedGroup(state, email, person.id, id);
  return Response.json({
    pending: !!found, deferred: found?.invite.deferred, group, person: group ? person.id : undefined,
    profile: found && !person.name && user.invite === id || undefined,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const user = await identity();
  if (!user || !formOrigin(request)) return new Response(null, { status: 403 });
  const fields = await request.json().catch(() => null);
  if (typeof fields?.id !== "string" || typeof fields.action !== "string" ||
      (fields.action === "correct" && typeof fields.email !== "string")) return new Response(null, { status: 400 });
  const { email, person, version } = user;
  const { id, action } = fields;
  if (action === "link" && person && !person.name && findInvitation(user.state, id, email)) {
    await startSession(email, { id: person.id, version, name: user.name, picture: user.picture, invite: id });
    return Response.json({ profile: true });
  }
  const managing = action === "withdraw" || action === "correct";
  const bootstrap = managing && bootstrapAdmin(HOME_GROUP, email) ? HOME_GROUP : undefined;
  if (!person?.name && !bootstrap) return new Response(null, { status: 403 });
  try {
    const token = crypto.randomUUID();
    const result = await updateState(state => {
      const actor = state.people.find(p => p.email?.toLowerCase() === email);
      if (actor?.id !== person?.id || (actor?.version ?? "") !== version)
        throw new GroupError("forbidden", 403);
      if (managing) {
        const next = withdraw(state, id, email, action === "correct" ? fields.email : undefined, bootstrap);
        return remember(state, next, findInvitation(state, id)!.group.id, email, token, action === "correct" ? id : undefined);
      }
      return respond(state, id, email, action);
    });
    const now = result.people.find(p => p.email?.toLowerCase() === email);
    const group = action === "accept" ? acceptedGroup(result, email, now?.id, id) : undefined;
    const relinked = !!now && !!person && now.id !== person.id;
    if (relinked) await startSession(email, { id: now.id, version, name: user.name, picture: user.picture });
    return Response.json({ group, relinked: relinked || undefined, undo: receipt(result, token)?.token });
  } catch (error) {
    if (error instanceof GroupError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
