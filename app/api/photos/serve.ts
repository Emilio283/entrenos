import { setTimeout as delay } from "node:timers/promises";
import { getSession } from "@/lib/session";
import { readState, updateState } from "@/lib/state";
import { deletePhoto, readPhoto } from "@/lib/storage";
import { audienceOf } from "@/lib/domain/visibility";
import { openOnce } from "@/lib/domain/workouts";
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
    if (!session) return Response.json({ error: "signed_out" }, { status: 401 });
    const denied = () => Response.json({ error: "unavailable" }, { status: 403 });
    if (request.headers.get("sec-fetch-site") === "cross-site") return denied();
    const { photo: id } = await context.params;
    const lookup = (state: State) => find(state, id, session.email, once);
    const initial = lookup(await readState());
    if (!initial || (once && initial.photo.seenBy.includes(initial.viewer.id))) return denied();
    const path = `photos/${id}.jpg`;
    const stream = await readPhoto(path);
    if (!stream) return denied();
    const headers = new Headers({
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (!once && (initial.viewer.id === initial.photo.by || initial.photo.seenBy.includes(initial.viewer.id))) {
      return new Response(stream, { headers });
    }
    const bytes = await new Response(stream).arrayBuffer();
    let allowed = false;
    let exhausted = false;
    let note: string | undefined;
    const commit = once ? updateState : recordView;
    await commit(state => {
      const current = lookup(state);
      allowed = exhausted = false;
      if (!current) return state;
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
    if (!allowed) return denied();
    if (exhausted) await deletePhoto(path).catch(console.error);
    if (note) headers.set("X-Workout-Note", Buffer.from(note).toString("base64url"));
    return new Response(bytes, { headers });
  };
}
