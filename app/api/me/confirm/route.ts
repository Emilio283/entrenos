import { copyGooglePhoto, jpeg, pathFor, prefix } from "@/app/api/people/photos/photos";
import { returnPath } from "@/lib/google";
import { formOrigin } from "@/lib/login";
import { findInvitation, respond } from "@/lib/domain/invitations";
import { clearInvitations } from "@/lib/domain/people";
import { hasInvitation } from "@/lib/domain/visibility";
import { endSession, identity, startSession } from "@/lib/session";
import { updateState } from "@/lib/state";
import { deletePhoto, writePhoto } from "@/lib/storage";
import { invitation } from "./invitation";

export async function POST(request: Request) {
  const origin = formOrigin(request);
  const user = await identity();
  const denied = () => new Response(null, { status: 403 });
  if (!origin || !user) return denied();
  const form = await request.formData();
  const name = String(form.get("name") ?? "").trim();
  const reject = form.has("reject");
  const path = returnPath(String(form.get("returnTo")));
  const file = reject ? null : form.get("photo");
  const bytes = file instanceof Blob && file.size <= 1024 * 1024 && await jpeg(Buffer.from(await file.arrayBuffer()));
  if (file && !bytes) return new Response(null, { status: 400 });
  const key = crypto.randomUUID();
  let destination = path;
  let confirmed = false;
  let first = false;
  let stored = false;
  let previous = "";
  if (bytes) await writePhoto(pathFor(key), bytes);
  try {
    const result = await updateState(state => {
      confirmed = false;
      const owner = state.people.find(p => p.id === form.get("id") && p.email?.toLowerCase() === user.email);
      if (!owner || owner.name || (owner.version ?? "") !== user.version) return state;
      const linked = user.invite && findInvitation(state, user.invite, user.email);
      const legacy = invitation(state, user.email, path);
      if (!legacy && !hasInvitation(state, user.email)) return state;
      destination = linked ? "/g/" + encodeURIComponent(linked.group.id) + "?welcome=1" : legacy ? path : "/";
      if (reject) {
        if (!legacy || owner.joined || owner.correction || state.groups.some(g => g.admins.includes(owner.id))) return state;
        return { ...state, groups: clearInvitations(state, owner.id), people: state.people.map(p => p === owner
          ? { ...owner, email: null, version: crypto.randomUUID() } : p) };
      }
      if (!name || name.length > 40) return state;
      first = !owner.joined;
      previous = owner.photo ?? "";
      confirmed = true;
      const profile = { ...owner, name, joined: true, photo: bytes ? prefix + key : owner.photo };
      const next = { ...state, people: state.people.map(p => p === owner ? profile : p) };
      return linked ? respond(next, linked.invite.id, user.email, "accept") : next;
    });
    if (reject) {
      await endSession();
      return Response.redirect(new URL("/no-soy", origin), 303);
    }
    if (!confirmed && user.invite && !findInvitation(result, user.invite, user.email))
      return Response.redirect(new URL("/?invite=" + encodeURIComponent(user.invite), origin), 303);
    if (!confirmed) return denied();
    stored = true;
    const owner = result.people.find(p => p.id === form.get("id"))!;
    if (bytes && previous.startsWith(prefix)) {
      await deletePhoto(pathFor(previous.slice(prefix.length))).catch(console.error);
    } else if (first && !owner.photo && user.picture) {
      await copyGooglePhoto(user.email, user.picture, owner.id);
    }
    if (user.invite) await startSession(user.email, { id: owner.id, version: user.version });
    return Response.redirect(new URL(destination, origin), 303);
  } finally {
    if (bytes && !stored) await deletePhoto(pathFor(key)).catch(console.error);
  }
}
