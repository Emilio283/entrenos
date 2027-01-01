import { bootstrapAdmin } from "@/lib/access";
import { GroupError } from "@/lib/domain/groups";
import { respond, withdraw } from "@/lib/domain/invitations";
import { groupsOf } from "@/lib/domain/visibility";
import { formOrigin } from "@/lib/login";
import { identity } from "@/lib/session";
import { HOME_GROUP, updateState } from "@/lib/state";

export async function POST(request: Request) {
  const user = await identity();
  if (!user || !formOrigin(request)) return new Response(null, { status: 403 });
  const fields = await request.json().catch(() => null);
  if (typeof fields?.id !== "string" || typeof fields.action !== "string" ||
      (fields.action === "correct" && typeof fields.email !== "string")) return new Response(null, { status: 400 });
  const { email, person, version } = user;
  const { id, action } = fields;
  const managing = action === "withdraw" || action === "correct";
  const bootstrap = managing && bootstrapAdmin(HOME_GROUP, email) ? HOME_GROUP : undefined;
  if (!person?.name && !bootstrap) return new Response(null, { status: 403 });
  try {
    const result = await updateState(state => {
      const actor = state.people.find(p => p.email?.toLowerCase() === email);
      if (actor?.id !== person?.id || (actor?.version ?? "") !== version)
        throw new GroupError("forbidden", 403);
      if (managing) return withdraw(state, id, email, action === "correct" ? fields.email : undefined, bootstrap);
      return respond(state, id, email, action);
    });
    const group = action === "accept" ? groupsOf(result, email).find(g =>
      g.people.some(m => m.id === person?.id && m.accepted === id))?.id : undefined;
    return Response.json({ group });
  } catch (error) {
    if (error instanceof GroupError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
