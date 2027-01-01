import { copyGooglePhoto } from "@/app/api/people/photos/photos";
import { groupsOf } from "@/lib/domain/visibility";
import { returnPath } from "@/lib/google";
import { formOrigin } from "@/lib/login";
import { endSession, identity } from "@/lib/session";
import { updateState } from "@/lib/state";

export async function POST(request: Request) {
  const origin = formOrigin(request);
  const user = await identity();
  if (!origin || !user) return new Response(null, { status: 403 });
  const form = await request.formData();
  const name = String(form.get("name") ?? "").trim();
  const reject = form.has("reject");
  let first = false;
  const result = await updateState(state => {
    first = false;
    const owner = state.people.find(p => p.id === form.get("id") && p.email?.toLowerCase() === user.email);
    if (!owner || owner.name || (owner.version ?? "") !== user.version || !groupsOf(state, user.email).length ||
      (reject ? owner.joined || state.groups.some(g => g.admins.includes(owner.id)) : !name || name.length > 40))
      return state;
    first = !owner.joined;
    const profile = reject ? { ...owner, email: null, correction: undefined, version: crypto.randomUUID() }
      : { ...owner, name, joined: true };
    return { ...state, people: state.people.map(p => p === owner ? profile : p) };
  });
  const owner = result.people.find(p => p.id === form.get("id"));
  if (reject) await endSession();
  else if (owner?.name === name && user.picture && owner.email?.toLowerCase() === user.email && !owner.photo &&
    first) await copyGooglePhoto(user.email, user.picture, owner.id);
  return Response.redirect(new URL(reject ? "/" : returnPath(String(form.get("returnTo"))), origin), 303);
}
