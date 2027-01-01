import { copyGooglePhoto, jpeg, pathFor, prefix } from "@/app/api/people/photos/photos";
import { returnPath } from "@/lib/google";
import { formOrigin } from "@/lib/login";
import { endSession, identity } from "@/lib/session";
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
  let confirmed = false;
  let first = false;
  let stored = false;
  let previous = "";
  if (bytes) await writePhoto(pathFor(key), bytes);
  try {
    const result = await updateState(state => {
      confirmed = false;
      const owner = state.people.find(p => p.id === form.get("id") && p.email?.toLowerCase() === user.email);
      if (!owner || owner.name || (owner.version ?? "") !== user.version || !invitation(state, user.email, path)) return state;
      if (reject) {
        if (owner.joined || owner.correction || state.groups.some(g => g.admins.includes(owner.id))) return state;
        return { ...state, people: state.people.map(p => p === owner
          ? { ...owner, email: null, version: crypto.randomUUID() } : p) };
      }
      if (!name || name.length > 40) return state;
      first = !owner.joined;
      previous = owner.photo ?? "";
      confirmed = true;
      const profile = { ...owner, name, joined: true, photo: bytes ? prefix + key : owner.photo };
      return { ...state, people: state.people.map(p => p === owner ? profile : p) };
    });
    if (reject) {
      await endSession();
      return Response.redirect(new URL("/no-soy", origin), 303);
    }
    if (!confirmed) return denied();
    stored = true;
    const owner = result.people.find(p => p.id === form.get("id"))!;
    if (bytes && previous.startsWith(prefix)) {
      await deletePhoto(pathFor(previous.slice(prefix.length))).catch(console.error);
    } else if (first && !owner.photo && user.picture) {
      await copyGooglePhoto(user.email, user.picture, owner.id);
    }
    return Response.redirect(new URL(path, origin), 303);
  } finally {
    if (bytes && !stored) await deletePhoto(pathFor(key)).catch(console.error);
  }
}
