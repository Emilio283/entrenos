import { remember, receipt } from "@/app/g/[group]/admin/changes";
import { bootstrapAdmin } from "@/lib/access";
import { GroupError } from "@/lib/domain/groups";
import { findInvitation, respond, withdraw } from "@/lib/domain/invitations";
import { groupsOf } from "@/lib/domain/visibility";
import { formOrigin } from "@/lib/login";
import { identity, startSession } from "@/lib/session";
import { HOME_GROUP, updateState } from "@/lib/state";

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
    const group = action === "accept" ? groupsOf(result, email).find(g =>
      g.people.some(m => m.id === now?.id && m.accepted === id))?.id : undefined;
    const relinked = !!now && !!person && now.id !== person.id;
    if (relinked) await startSession(email, { id: now.id, version, name: user.name, picture: user.picture });
    return Response.json({ group, relinked: relinked || undefined, undo: receipt(result, token)?.token });
  } catch (error) {
    if (error instanceof GroupError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
