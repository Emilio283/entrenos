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

export function serve(once: boolean) {
  return async (request: Request, context: { params: Promise<{ photo: string }> }) => {
    const session = await getSession();
    if (!session) return Response.json({ error: "signed_out" }, { status: 401 });
    const denied = () => Response.json({ error: "unavailable" }, { status: 403 });
    if (request.headers.get("sec-fetch-site") === "cross-site") return denied();
    const { photo: id } = await context.params;
    const lookup = (state: State) => find(state, id, session.email, once);
    const initial = lookup(await readState());
    if (!initial || (once && (initial.photo.by === initial.viewer.id ||
      initial.photo.seenBy.includes(initial.viewer.id)))) return denied();
    const path = `photos/${id}.jpg`;
    const stream = await readPhoto(path);
    if (!stream) return denied();
    const bytes = await new Response(stream).arrayBuffer();
    let allowed = false;
    let exhausted = false;
    let note: string | undefined;
    await updateState(state => {
      const current = lookup(state);
      allowed = exhausted = false;
      if (!current) return state;
      const { viewer, workout, photo, audience } = current;
      if (once) {
        const result = openOnce(state.workouts, id, viewer.id, audience);
        allowed = result.allowed;
        exhausted = result.exhausted;
        note = workout.notes.find(item => item.by === photo.by)?.text;
        return allowed ? { ...state, workouts: result.workouts } : state;
      }
      allowed = true;
      if (viewer.id === photo.by || photo.seenBy.includes(viewer.id)) return state;
      const photos = workout.photos.map(p => p === photo ? { ...p, seenBy: [...p.seenBy, viewer.id] } : p);
      return { ...state, workouts: state.workouts.map(w => w === workout ? { ...w, photos } : w) };
    });
    if (!allowed) return denied();
    if (exhausted) await deletePhoto(path).catch(console.error);
    return new Response(bytes, { headers: {
      ...(note && { "X-Workout-Note": Buffer.from(note).toString("base64url") }),
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  };
}
