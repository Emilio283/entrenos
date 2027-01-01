import { canLog } from "@/lib/domain/group-types";
import { checkMembership, memberRoute } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";
import type { Photo, State, Workout } from "@/lib/domain/types";
import { workoutsIn } from "@/lib/domain/visibility";
import { editWorkout, joinWorkout, leaveWorkout, logWorkout, setNote } from "@/lib/domain/workouts";
import { signedCookie } from "@/lib/signed-cookie";
import { updateState } from "@/lib/state";
import { deletePhoto, writePhoto } from "@/lib/storage";
import { today } from "@/lib/today";
import { fail, input } from "./input";

type Action = "save" | "edit" | "remove" | "join" | "leave" | "rejoin";
type Receipt = { id: string; by: string; group: string; createdAt: string; solo?: Pick<Workout, "date" | "type"> };
const undo = signedCookie<Receipt>("leave", 180);
const path = (photo: Photo) => `photos/${photo.id}.jpg`;
const discard = (photo: Photo) => deletePhoto(path(photo)).catch(console.error);

export function mutate(request: Request, group: string, action: Action, target?: string) {
  return memberRoute(group, async ({ state, me }) => {
    let uploaded: Photo | undefined;
    try {
      if (request.headers.get("sec-fetch-site") === "cross-site") fail("forbidden", 403);
      const data: Awaited<ReturnType<typeof input>> =
        ["save", "edit", "join"].includes(action) ? await input(request) : {};
      const id = target ?? data.id;
      if (!id || (action === "save" && !data.type)) fail("invalid");
      const by = me.id;
      const email = state.people.find(p => p.id === by)!.email!.toLowerCase();
      const token = action === "rejoin" ? await undo.read() : null;
      const date = action === "save" ? await today() : "";
      const createdAt = new Date().toISOString();
      const photo = data.bytes ? {
        id: crypto.randomUUID(), by, once: data.once ?? false, seenBy: [],
      } : undefined;
      let removed: Photo[] = [];
      let receipt: Receipt | undefined;

      function change(current: State): State {
        checkMembership(current, group, email, by);
        const activeGroup = current.groups.find(g => g.id === group)!;
        const members = new Set(activeGroup.people.map(p => p.id));
        if (data.people?.some(person => !members.has(person))) fail("invalid");
        const list = current.workouts;
        const old = list.find(w => w.id === id);
        removed = [];
        if (old && !workoutsIn(current, group).some(w => w.id === id)) fail("unavailable", 404);
        if (action === "save") {
          if (old && old.createdBy !== by) fail("forbidden", 403);
          if (old) return current;
          if (!canLog(activeGroup, data.type!)) fail("invalid");
          return { ...current, workouts: logWorkout(list, {
            id: id!, type: data.type!, date, createdAt, createdBy: by,
            notes: data.note ? [{ by, text: data.note }] : [],
            people: [by, ...data.people ?? []], photos: photo ? [photo] : [], shares: [{ group, by }],
          }) };
        }
        if (action === "rejoin" && !old && token?.solo && token.id === id &&
          token.by === by && token.group === group) {
          return { ...current, workouts: logWorkout(list, {
            ...token.solo, id: token.id, createdBy: by, createdAt: token.createdAt,
            people: [by], notes: [], photos: [], shares: [{ group, by }],
          }) };
        }
        if (!old) fail("unavailable", 404);
        let workouts;
        if (action === "join" || action === "rejoin") {
          if (action === "rejoin" && (token?.group !== group || token.id !== id || token?.by !== by ||
            token.createdAt !== old.createdAt)) fail("expired", 403);
          const existing = old.photos.some(p => p.by === by);
          workouts = joinWorkout(list, old.id, [by], existing ? undefined : photo);
        } else if (action === "edit" && data.note !== undefined && data.type === undefined &&
          data.people === undefined && data.once === undefined && data.bytes === undefined) {
          if (!old.people.includes(by)) fail("forbidden", 403);
          workouts = list;
        } else if (action === "leave") {
          if (!old.people.includes(by)) fail("invalid");
          receipt = {
            id: old.id, by, group, createdAt: old.createdAt,
            solo: old.people.length === 1 ? { type: old.type, date: old.date } : undefined,
          };
          workouts = leaveWorkout(list, old.id, by);
        } else {
          if (old.createdBy !== by) fail("forbidden", 403);
          if (action === "edit" && data.type !== undefined && data.type !== old.type &&
            !canLog(activeGroup, data.type)) fail("invalid");
          const hidden = old.people.filter(person => !members.has(person));
          workouts = action === "remove" ? list.filter(w => w !== old) :
            editWorkout(list, old.id, by, {
              type: data.type, once: data.once,
              people: data.people && [...data.people, ...hidden],
              photo: data.bytes === null ? null : photo,
            });
        }
        if (data.note !== undefined && (action === "edit" || action === "join")) {
          workouts = setNote(workouts, old.id, by, data.note);
        }
        const kept = workouts.find(w => w.id === id)?.photos ?? [];
        removed = old.photos.filter(p => !kept.some(k => k.id === p.id));
        return workouts === list ? current : { ...current, workouts };
      }

      const preview = change(state);
      if (photo && data.bytes && preview !== state) {
        await writePhoto(path(photo), data.bytes);
        uploaded = photo;
      }
      const result = await updateState(current => {
        const next = change(current);
        if (photo && !uploaded && next !== current &&
          next.workouts.some(w => w.photos.includes(photo))) fail("retry", 409);
        return next;
      });
      if (result.workouts.some(w => w.photos.some(p => p.id === photo?.id))) uploaded = undefined;
      await Promise.all(removed.map(discard));
      if (receipt) await undo.write(receipt);
      if (action === "rejoin") await undo.clear();
      if (action === "remove" || action === "leave") return new Response(null, { status: 204 });
      return Response.json(postsIn(result, group, by).find(post => post.id === id));
    } catch (error) {
      if (error instanceof Response) return error;
      if (error instanceof SyntaxError) return Response.json({ error: "invalid" }, { status: 400 });
      if (error instanceof Error && error.message === "seen")
        return Response.json({ error: "seen" }, { status: 409 });
      throw error;
    } finally {
      if (uploaded) await discard(uploaded);
    }
  });
}
