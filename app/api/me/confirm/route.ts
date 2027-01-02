import { discardUnused } from "@/app/g/[group]/admin/changes";
import { copyGooglePhoto, discard, jpeg, pathFor, prefix } from "@/app/api/people/photos/photos";
import { returnPath } from "@/lib/google";
import { formOrigin } from "@/lib/login";
import { findInvitation, respond } from "@/lib/domain/invitations";
import type { State } from "@/lib/domain/types";
import { clearInvitations } from "@/lib/domain/people";
import { hasInvitation } from "@/lib/domain/visibility";
import { endSession, identity, startSession } from "@/lib/session";
import { updateState } from "@/lib/state";
import { writePhoto } from "@/lib/storage";
import { canReject, invitation } from "./invitation";

export async function POST(request: Request) {
  const origin = formOrigin(request);
  const user = await identity();
  const denied = () => new Response(null, { status: 403 });
  if (!origin || !user) return denied();
  const form = await request.formData();
  const id = form.get("id");
  if (typeof id !== "string") return denied();
  const acceptedIn = (state: State, link: string) => state.groups.find(g => !g.deleted &&
    g.people.some(m => m.id === id && !m.left && m.accepted === link));
  const welcome = (group: string) => "/g/" + encodeURIComponent(group) + "?welcome=1";
  const name = String(form.get("name") ?? "").trim();
  const reject = form.has("reject");
  const path = returnPath(String(form.get("returnTo")));
  const file = reject ? null : form.get("photo");
  const bytes = file instanceof Blob && file.size <= 1024 * 1024 && await jpeg(Buffer.from(await file.arrayBuffer()));
  if (file && !bytes) return new Response(null, { status: 400 });
  const key = crypto.randomUUID();
  let destination = path;
  let accepted: string | undefined;
  let applied = false;
  let first = false;
  let stored = false;
  let previous: string | null = null;
  try {
    if (bytes) await writePhoto(pathFor(key), bytes);
    const result = await updateState(state => {
      const owner = state.people.find(p => p.id === id && p.email?.toLowerCase() === user.email);
      if (applied && !reject && owner?.joined && owner.name === name && (owner.version ?? "") === user.version &&
          owner.photo === (bytes ? prefix + key : previous) &&
          (!accepted || acceptedIn(state, accepted))) return state;
      applied = false;
      if (!owner || owner.name || (owner.version ?? "") !== user.version) return state;
      const linked = user.invite && findInvitation(state, user.invite, user.email);
      const legacy = invitation(state, user.email, path);
      if (!legacy && !hasInvitation(state, user.email)) return state;
      destination = linked ? welcome(linked.group.id) : legacy ? path : "/";
      if (reject) {
        if (!legacy || !canReject(state, owner)) return state;
        applied = true;
        return { ...state, groups: clearInvitations(state, owner.id), people: state.people.map(p => p === owner
          ? { ...owner, email: null, version: crypto.randomUUID() } : p) };
      }
      if (!name || name.length > 40) return state;
      first = !owner.joined;
      previous = owner.photo;
      applied = true;
      const profile = { ...owner, name, joined: true, photo: bytes ? prefix + key : owner.photo,
        bellReadAt: owner.bellReadAt ?? new Date().toISOString() };
      const next = { ...state, people: state.people.map(p => p === owner ? profile : p) };
      accepted = linked ? linked.invite.id : undefined;
      return accepted ? respond(next, accepted, user.email, "accept") : next;
    });
    if (!applied) {
      const confirmed = !reject && result.people.find(p => p.id === id && p.joined && p.name &&
        p.email?.toLowerCase() === user.email && (p.version ?? "") === user.version);
      const link = user.invite ?? user.confirmed;
      const group = confirmed && confirmed.name === name && link && acceptedIn(result, link);
      if (group) {
        if (user.invite) await startSession(user.email, { id, version: user.version, confirmed: link });
        return Response.redirect(new URL(welcome(group.id), origin), 303);
      }
      if (user.invite && (confirmed || !findInvitation(result, user.invite, user.email)))
        return Response.redirect(new URL("/?invite=" + encodeURIComponent(user.invite), origin), 303);
      return confirmed ? Response.redirect(new URL(path, origin), 303) : denied();
    }
    if (reject) {
      await endSession();
      return Response.redirect(new URL("/no-soy", origin), 303);
    }
    stored = true;
    const owner = result.people.find(p => p.id === id)!;
    if (bytes) {
      await discard(previous);
    } else if (first && !owner.photo && user.picture) {
      await copyGooglePhoto(user.email, user.picture, owner.id);
    }
    if (user.invite) await startSession(user.email, { id: owner.id, version: user.version, confirmed: accepted });
    return Response.redirect(new URL(destination, origin), 303);
  } finally {
    if (bytes && !stored) await discardUnused(key);
  }
}
