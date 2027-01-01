import { canLog } from "@/lib/domain/group-types";
import { currentAccount } from "@/lib/access";
import { changeShares, ShareError } from "@/lib/domain/share";
import { postsIn } from "@/lib/domain/posts";
import { syncResponses } from "@/lib/domain/responses";
import type { Photo, State } from "@/lib/domain/types";
import { currentMembers, workoutsIn } from "@/lib/domain/visibility";
import { editWorkout, joinWorkout, leaveWorkout, logWorkout, ownsWorkout, setNote } from "@/lib/domain/workouts";
import { departure, prune, restore } from "./undo";
import { updateState } from "@/lib/state";
import { deletePhoto, writePhoto } from "@/lib/storage";
import { today } from "@/lib/today";
import { fail, input } from "./input";

type Action = "save" | "edit" | "remove" | "join" | "leave" | "rejoin";
const path = (photo: Photo) => `photos/${photo.id}.jpg`;
const discard = (photo: Photo) => deletePhoto(path(photo)).catch(console.error);

export async function mutate(request: Request, group: string, action: Action, target?: string) {
  const account = await currentAccount();
  if (!account?.person) return Response.json({ error: account ? "forbidden" : "signed_out" }, { status: account ? 403 : 401 });
  const { state, person: me, email } = account;
  function access(current: State) {
    const activeGroup = current.groups.find(g => g.id === group);
    if (!activeGroup || !current.people.some(p => p.id === me.id && p.email?.toLowerCase() === email)) fail("forbidden", 403);
    const members = new Set(currentMembers(activeGroup).map(p => p.id));
    const personal = !members.has(me.id);
    if (personal && !((action === "edit" || action === "remove") &&
        activeGroup.people.some(p => p.id === me.id) && current.workouts.some(w =>
          w.id === target && ownsWorkout(w, me.id) && w.shares.some(s => s.group === group)))) {
      fail("forbidden", 403);
    }
    return { activeGroup, members, personal };
  }
  let uploaded: Photo | undefined;
  try {
    access(state);
    if (request.headers.get("sec-fetch-site") === "cross-site") fail("forbidden", 403);
    const data: Awaited<ReturnType<typeof input>> =
      ["save", "edit", "join"].includes(action) ? await input(request) : {};
    const id = target ?? data.id;
    if (!id || (action === "save" && !data.type)) fail("invalid");
    const by = me.id;
    if (action === "edit" && data.people !== undefined) fail("invalid");
    if (data.shares && action !== "edit") fail("invalid");
    const date = action === "save" ? await today() : "";
    const createdAt = new Date().toISOString();
    const photo = data.bytes ? {
      id: crypto.randomUUID(), by, once: data.once ?? false, seenBy: [],
    } : undefined;
    let removed: Photo[] = [];

    function change(current: State): State {
      const { activeGroup, members, personal } = access(current);
      if (personal && (data.add?.length || data.remove?.length || data.shares)) fail("forbidden", 403);
      for (const ids of [data.people, data.add, data.remove]) {
        if (ids?.some(person => !members.has(person))) fail("invalid");
      }
      const list = current.workouts;
      const old = list.find(w => w.id === id);
      removed = [];
      if (action === "rejoin") return restore(current, group, by, id!);
      const visible = workoutsIn(current, group);
      if (old && !personal && !visible.some(w => w.id === id)) fail("unavailable", 404);
      if (action === "save") {
        if (old && old.createdBy !== by) fail("forbidden", 403);
        if (old) return current;
        if (!canLog(activeGroup, data.type!)) fail("invalid");
        const tagged = visible.filter(w => w.people.some(person => data.people?.includes(person)));
        const mine = visible.filter(w => w.createdBy !== by && w.people.includes(by) &&
          !w.photos.some(p => p.by === by));
        const candidates = [...mine, ...tagged.filter(w => !w.people.includes(by))];
        const matches = candidates.filter(w => w.date === date && !data.confirmed?.includes(w.id)).map(w => w.id);
        if (matches.length) throw Response.json({ error: "same_day", matches }, { status: 409 });
        return { ...current, workouts: logWorkout(list, {
          id: id!, type: data.type!, date, createdAt, createdBy: by,
          notes: data.note ? [{ by, text: data.note }] : [],
          people: [by, ...data.people ?? []], photos: photo ? [photo] : [], shares: [{ group, by }],
        }) };
      }
      if (!old) fail("unavailable", 404);
      let workouts;
      if (action === "join") {
        if (photo && old.photos.some(p => p.by === by)) fail("already_attached", 409);
        workouts = joinWorkout(list, old.id, [by], photo);
      } else if (action === "edit" && !data.shares && data.note !== undefined && data.type === undefined &&
        data.add === undefined && data.remove === undefined && data.once === undefined && data.bytes === undefined) {
        if (!old.people.includes(by)) fail("forbidden", 403);
        workouts = list;
      } else if (action === "leave") {
        if (!old.people.includes(by)) fail("invalid");
        const departures = [...current.departures ?? [], departure(current, old, group, by)];
        return { ...current, departures, workouts: leaveWorkout(list, old.id, by) };
      } else {
        if (!ownsWorkout(old, by)) fail("forbidden", 403);
        if (data.bytes === null && data.note === undefined && old.notes.some(n => n.by === by) &&
          old.photos.some(p => p.by === by && p.once)) fail("private_note", 409);
        if (action === "edit" && data.type !== undefined && data.type !== old.type &&
          !canLog(activeGroup, data.type)) fail("invalid");
        workouts = action === "remove" ? list.filter(w => w !== old) :
          editWorkout(list, old.id, by, {
            type: data.type, once: data.once,
            add: data.add, remove: data.remove,
            photo: data.bytes === null ? null : photo,
          });
      }
      if (data.note !== undefined && (action === "edit" || action === "join")) {
        workouts = setNote(workouts, old.id, by, data.note);
      }
      const kept = workouts.find(w => w.id === id)?.photos ?? [];
      removed = old.photos.filter(p => !kept.some(k => k.id === p.id));
      const next = workouts === list ? current : { ...current, workouts };
      return data.shares ? changeShares(next, group, old.id, by, data.shares) : next;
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
      return syncResponses(current, prune(next, removed), by, createdAt);
    });
    if (result.workouts.some(w => w.photos.some(p => p.id === photo?.id))) uploaded = undefined;
    await Promise.all(removed.map(discard));
    if (action === "remove" || action === "leave") return new Response(null, { status: 204 });
    const { personal, activeGroup } = access(result);
    const view = personal ? { ...result, groups: [{ ...activeGroup, deleted: undefined,
      people: activeGroup.people.filter(p => p.id === by) }] } : result;
    return Response.json(postsIn(view, group, by).find(post => post.id === id) ?? null);
  } catch (error) {
    if (error instanceof ShareError) return Response.json({ error: "forbidden" }, { status: 403 });
    if (error instanceof Response) return error;
    if (error instanceof SyntaxError) return Response.json({ error: "invalid" }, { status: 400 });
    if (error instanceof Error && error.message === "seen")
      return Response.json({ error: "seen" }, { status: 409 });
    throw error;
  } finally {
    if (uploaded) await discard(uploaded);
  }
}
