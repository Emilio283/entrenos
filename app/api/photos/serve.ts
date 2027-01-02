import { setTimeout as delay } from "node:timers/promises";
import { getSession } from "@/lib/session";
import { noStore, photoHeaders } from "@/lib/photo-headers";
import { readFreshState, updateState } from "@/lib/state";
import { deletePhoto, readPhoto } from "@/lib/storage";
import { audienceOf } from "@/lib/domain/visibility";
import { openOnce, privacyLocked } from "@/lib/domain/workouts";
import type { State } from "@/lib/domain/types";

function find(state: State, id: string, email: string, once: boolean) {
  const viewer = state.people.find(person => person.email?.toLowerCase() === email);
  const workout = state.workouts.find(w => w.photos.some(p => p.id === id));
  const photo = workout?.photos.find(p => p.id === id);
  if (!viewer || !workout || !photo || photo.once !== once) return;
  const audience = audienceOf(state, workout, photo);
  if (audience.includes(viewer.id)) return { viewer, workout, photo, audience };
}

type View = (state: State) => State;
let batch: { views: View[]; done: Promise<State> } | undefined;

function recordView(view: View) {
  if (!batch) {
    const views: View[] = [];
    const done = delay(20).then(() => {
      batch = undefined;
      return updateState(state => views.reduce((value, apply) => apply(value), state));
    });
    batch = { views, done };
  }
  batch.views.push(view);
  return batch.done;
}

export function serve(once: boolean) {
  return async (request: Request, context: { params: Promise<{ photo: string }> }) => {
    const session = await getSession();
    if (!session) return Response.json({ error: "signed_out" }, { status: 401, headers: noStore });
    const denied = (seen = false) => Response.json({ error: seen ? "already_seen" : "unavailable" }, { status: 403, headers: noStore });
    if (request.headers.get("sec-fetch-site") === "cross-site") return denied();
    const { photo: id } = await context.params;
    const lookup = (state: State) => find(state, id, session.email, once);
    const initial = lookup(session.state);
    if (!initial) return denied();
    const seen = (entry: ReturnType<typeof find>) =>
      entry?.viewer.id === initial.viewer.id && entry.photo.seenBy.includes(entry.viewer.id);
    if (once && seen(initial)) return denied(true);
    const path = `photos/${id}.jpg`;
    const locked = !once && privacyLocked(initial.photo);
    const stream = await readPhoto(path);
    if (!stream) return denied(once && seen(lookup(await readFreshState())));
    if (!once && (initial.viewer.id === initial.photo.by || initial.photo.seenBy.includes(initial.viewer.id))) {
      return new Response(stream, { headers: photoHeaders(locked) });
    }
    const bytes = await new Response(stream).arrayBuffer();
    let allowed = false;
    let exhausted = false;
    let note: string | undefined;
    const commit = once ? updateState : recordView;
    const committed = await commit(state => {
      const current = lookup(state);
      allowed = exhausted = false;
      if (!current || current.viewer.id !== initial.viewer.id) return state;
      const { viewer, workout, photo, audience } = current;
      if (once) {
        const result = openOnce(state.workouts, id, viewer.id, audience);
        allowed = result.allowed;
        exhausted = result.exhausted;
        note = workout.notes.find(item => item.by === photo.by)?.text;
        return result.workouts === state.workouts ? state : { ...state, workouts: result.workouts };
      }
      allowed = true;
      if (viewer.id === photo.by || photo.seenBy.includes(viewer.id)) return state;
      const photos = workout.photos.map(p => p === photo ? { ...p, seenBy: [...p.seenBy, viewer.id] } : p);
      return { ...state, workouts: state.workouts.map(w => w === workout ? { ...w, photos } : w) };
    });
    if (!allowed) return denied(once && seen(lookup(committed)));
    if (exhausted) await deletePhoto(path).catch(console.error);
    const headers = photoHeaders(!once);
    if (note) headers.set("X-Workout-Note", Buffer.from(note).toString("base64url"));
    return new Response(bytes, { headers });
  };
}
