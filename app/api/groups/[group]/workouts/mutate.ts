import { createHash } from "node:crypto";
import { canLog } from "@/lib/domain/group-types";
import { currentAccount } from "@/lib/access";
import { changeShares, ShareError } from "@/lib/domain/share";
import { postsIn } from "@/lib/domain/posts";
import { syncResponses } from "@/lib/domain/responses";
import type { Photo, State } from "@/lib/domain/types";
import { currentMembers, leftGroup, preserveHistory, workoutsIn } from "@/lib/domain/visibility";
import { editWorkout, joinWorkout, leaveWorkout, logWorkout, ownsWorkout, setNote } from "@/lib/domain/workouts";
import { personalType } from "./personal";
import { departure, prune, restore } from "./undo";
import { updateState } from "@/lib/state";
import { discardUnused } from "@/app/g/[group]/admin/changes";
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
  const author = request.headers.get("X-Author");
  if (author && author !== me.id) return Response.json({ error: "signed_out" }, { status: 401 });
  function access(current: State, postId = target) {
    const activeGroup = current.groups.find(g => g.id === group);
    if (!activeGroup || activeGroup.deleted || !current.people.some(p => p.id === me.id && p.email?.toLowerCase() === email)) fail(leftGroup(activeGroup, me.id) ? "left_group" : "forbidden", 403);
    const members = new Set(currentMembers(activeGroup).map(p => p.id));
    const personal = !members.has(me.id);
    if (personal && !((action === "edit" || action === "remove" || action === "leave") &&
        workoutsIn(current, group).some(w => w.id === postId && w.people.includes(me.id)))) {
      fail(leftGroup(activeGroup, me.id) ? "left_group" : "forbidden", 403);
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
    if (data.owner !== undefined && data.owner !== by) fail("wrong_account", 409);
    const personalId = crypto.randomUUID();
    let resultId = id;
    if (action === "edit" && data.people !== undefined) fail("invalid");
    if (data.shares && action !== "edit") fail("invalid");
    const date = action === "save" || (action === "join" && data.expectedDate !== undefined) ? await today() : "";
    const createdAt = new Date().toISOString();
    const replacement = action === "edit" && data.bytes
      ? createHash("sha256").update(new Uint8Array(data.bytes)).digest("hex")
      : undefined;
    const joinRequest = action === "join" && data.id && data.bytes
      ? createHash("sha256").update(JSON.stringify([data.id, data.once ?? false, data.note]))
        .update(new Uint8Array(data.bytes)).digest("hex")
      : undefined;
    const photo = data.bytes ? {
      id: crypto.randomUUID(), by, once: data.once ?? false, seenBy: [], replacement, joinRequest,
    } : undefined;
    let removed: Photo[] = [];

    function change(current: State): State {
      const { activeGroup, members, personal } = access(current);
      resultId = id!;
      if (personal && action === "edit" && (!data.type || data.add || data.remove || data.shares ||
        data.bytes !== undefined || data.note !== undefined || data.once !== undefined)) fail(leftGroup(activeGroup, me.id) ? "left_group" : "forbidden", 403);
      const list = current.workouts;
      const old = list.find(w => w.id === id);
      if (photo && old?.photos.some(p => p.id === photo.id)) return current;
      removed = [];
      if (action === "rejoin") return restore(current, group, by, id!);
      const visible = workoutsIn(current, group);
      if (old && !personal && !visible.some(w => w.id === id)) fail("unavailable", 404);
      if (action === "save" && old) {
        if (old.createdBy !== by) fail("forbidden", 403);
        return current;
      }
      for (const ids of [data.people, data.add, data.remove]) {
        if (ids?.some(person => !members.has(person))) fail("invalid");
      }
      if (action === "save") {
        if (!canLog(activeGroup, data.type!)) fail("type_removed");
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
      if (personal) {
        if (action !== "edit") workouts = leaveWorkout(list, old.id, by);
        else {
          if (data.type !== old.type && !canLog(activeGroup, data.type!)) fail("type_removed");
          if (data.type === old.type) return current;
          if (old.people.length > 1) resultId = personalId;
          workouts = personalType(list, old, by, data.type!, personalId);
        }
      } else if (action === "join") {
        if (!photo && old.people.includes(by) &&
          (old.notes.find(n => n.by === by)?.text ?? "") === (data.note ?? "")) return current;
        if (joinRequest && old.photos.some(p => p.by === by && p.joinRequest === joinRequest)) return current;
        if (data.expectedDate !== undefined && (data.expectedDate !== date || old.date !== date)) fail("day_changed", 409);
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
        const samePhoto = replacement && old.photos.some(p => p.by === by && p.replacement === replacement &&
          p.once === (data.once ?? p.once));
        if (action === "edit" && old.photos.some(p => p.by !== by && data.remove?.includes(p.by) &&
          !data.removePhotos?.includes(p.id))) fail("photo_changed", 409);
        if (data.bytes === null && data.note === undefined && old.notes.some(n => n.by === by) &&
          old.photos.some(p => p.by === by && p.once)) fail("private_note", 409);
        if (action === "edit" && data.type !== undefined && data.type !== old.type &&
          !canLog(activeGroup, data.type)) fail("type_removed");
        workouts = action === "remove" ? list.filter(w => w !== old) :
          editWorkout(list, old.id, by, {
            type: data.type, once: data.once,
            add: data.add, remove: data.remove,
            photo: data.bytes === null ? null : samePhoto ? undefined : photo,
          });
      }
      const editingNote = action === "edit" && (data.note !== data.expectedNote || data.bytes === null);
      if (data.note !== undefined && (action === "join" || editingNote)) {
        if (action === "edit" && data.expectedNote !== undefined) {
          const savedNote = old.notes.find(note => note.by === by)?.text ?? "";
          const deletingPhoto = data.bytes === null && old.photos.some(photo => photo.by === by);
          if (savedNote !== data.expectedNote && (savedNote !== data.note || deletingPhoto))
            throw Response.json({ error: "note_changed", savedNote }, { status: 409 });
        }
        workouts = setNote(workouts, old.id, by, data.note);
      }
      if (workouts === list && !data.shares) return current;
      const kept = workouts.flatMap(w => w.id === id || w.id === personalId ? w.photos : []);
      removed = old.photos.filter(p => !kept.some(k => k.id === p.id));
      if (action === "join" || action === "edit") {
        workouts = workouts.map(w => w.id === id ? preserveHistory(current, old, w) : w);
      }
      const next = workouts === list ? current : { ...current, workouts };
      return data.shares ? changeShares(next, group, old.id, by, data.shares) : next;
    }

    const preview = change(state);
    if (photo && data.bytes && preview.workouts.some(w => w.photos.some(p => p.id === photo.id))) {
      uploaded = photo;
      await writePhoto(path(photo), data.bytes);
    }
    const result = await updateState(current => {
      const next = change(current);
      if (photo && !uploaded && next !== current &&
        next.workouts.some(w => w.photos.some(p => p.id === photo.id))) fail("retry", 409);
      return syncResponses(current, prune(next, removed), by, createdAt);
    });
    if (result.workouts.some(w => w.photos.some(p => p.id === photo?.id))) uploaded = undefined;
    await Promise.all(removed.map(discard));
    if (action === "remove" || action === "leave") return new Response(null, { status: 204 });
    const { personal, activeGroup } = access(result, resultId);
    const view = personal ? { ...result, groups: [{ ...activeGroup, deleted: undefined,
      people: activeGroup.people.filter(p => p.id === by) }] } : result;
    return Response.json(postsIn(view, group, by).find(post => post.id === resultId) ?? null);
  } catch (error) {
    if (error instanceof ShareError) return Response.json({ error: "forbidden" }, { status: 403 });
    if (error instanceof Response) return error;
    if (error instanceof SyntaxError) return Response.json({ error: "invalid" }, { status: 400 });
    if (error instanceof Error && error.message === "seen")
      return Response.json({ error: "seen" }, { status: 409 });
    throw error;
  } finally {
    if (uploaded) await discardUnused(uploaded.id);
  }
}
