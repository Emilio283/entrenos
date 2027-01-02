"use client";

import { Gone, Loading } from "@/components/ui/feedback";
import { useState } from "react";
import { useLeave } from "@/components/ui/leave";
import { useOverlayBack } from "@/components/ui/track-back";
import { useRefresh } from "@/components/ui/use-refresh";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useTypes } from "@/components/group/types";
import { namesOf } from "@/lib/text/names";
import { participants } from "@/components/group/people";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { AlsoShare } from "@/components/share/also-share";
import { IconButton } from "@/components/ui/icon-button";
import { Button } from "@/components/ui/button";
import type { Post, PostPhoto } from "@/lib/domain/posts";
import { editWorkout, removeWorkout, RequestError, type Draft } from "@/lib/client/workouts";
import { candidates, changes, missingCompanions, privateNote } from "./rules";
import { shrink } from "@/lib/client/image";
import { Photo, PostingError, useFailure } from "./photo";
import { Writing } from "./writing";
import { saveRecovery } from "./submit";
import { useSubmit } from "./use-submit";
import { Once, Picker } from "./picker";
import s from "./log.module.css";

export function Editor({ page = false, posts, post, initial, onBack, onSaved, onDeleted }: {
  posts: Post[];
  post?: Post;
  page?: boolean;
  initial?: Draft;
  onBack: (draft: Draft) => void;
  onSaved: (post: Post, photo: Blob | null) => void;
  onDeleted: () => void;
}) {
  const { id, name, members, me, today } = useGroup();
  const { t, locale } = useText();
  const c = t.camera;
  const failure = useFailure();
  const refresh = useRefresh();
  const original = post?.photos.find(photo => photo.by === me.id);
  const { nameOf } = useTypes();
  const [draft, update] = useState<Draft>(() => initial ?? {
    note: post!.notes.find(n => n.by === me.id)?.text,
    id: post!.id, people: post!.people, type: post!.type, photo: null, once: original?.once ?? false,
  });
  const [matches, setMatches] = useState(() =>
    initial?.photo ? candidates(posts, today, me.id, undefined, initial.confirmed).map(post => post.id) : []);
  const [shares, setShares] = useState<Record<string, boolean>>({});
  const [erase, setErase] = useState<"workout" | "private">();
  const [removing, ask] = useState<PostPhoto>();
  const [confirmedPhotos, setConfirmedPhotos] = useState<PostPhoto[]>([]);
  const [removePhoto, setRemovePhoto] = useState(false);
  const { save, recovery } = useSubmit(posts, onSaved, onDeleted);
  const [resume, setResume] = useState<() => Promise<void>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const match = posts.find(post => post.id === matches[0]);
  const attach = match?.people.includes(me.id);
  const preview = match?.photos.find(photo => !photo.once);
  const others = participants(match?.people.filter(id => id !== me.id) ?? [], members);
  const omitted = match && namesOf(participants(missingCompanions(match, draft, me.id), members), locale);
  const leave = useLeave();
  const retry = recovery(busy, run);
  function back() {
    setError("");
    if (erase) {
      if (erase === "private") setRemovePhoto(false);
      setErase(undefined);
    } else if (match) setMatches([]);
    else leave(() => onBack(draft));
  }
  useOverlayBack(() => {
    if (busy || retry) return;
    if (resume) setResume(undefined);
    else back();
  }, page);
  if (post && !post.mine && !original) return null;

  async function run(action: () => Promise<void>, image = false) {
    setResume(undefined);
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      if (saveRecovery(err) === "login") {
        setResume(() => action);
      } else if (err instanceof RequestError && err.code === "private_note") {
        setErase("private");
      } else if (err instanceof RequestError && err.code === "same_day") {
        setMatches(err.matches);
        refresh();
      } else {
        if (err instanceof RequestError && err.code === "type_removed")
          update(current => ({ ...current, type: post?.type ?? "otro" }));
        setError(failure(err, image));
      }
    } finally {
      setBusy(false);
    }
  }

  function togglePerson(person: string) {
    const selected = draft.people.includes(person);
    const photo = selected && post?.photos.find(p => p.by === person);
    if (photo && removing?.id !== photo.id) return ask(photo);
    if (photo) setConfirmedPhotos(items => [...items, photo]);
    else if (!selected) setConfirmedPhotos(items => items.filter(p => p.by !== person));
    ask(undefined);
    update({ ...draft, people: selected ? draft.people.filter(id => id !== person) : [...draft.people, person] });
  }

  function submit(next: Draft, target?: Post) {
    return run(async () => {
      if (!post) return save(next, target);
      const removal = erase === "private" ? "both" : removePhoto ? "photo" : undefined;
      if (removal === "photo" && privateNote(post, me.id, next)) {
        setErase("private");
        return;
      }
      const saved = await editWorkout(id, post.id, !post.mine ? { note: next.note ?? "" } : {
        ...changes(post, me.id, next, removal),
        removePhotos: confirmedPhotos.length ? confirmedPhotos.map(p => p.id) : undefined,
        shares: Object.keys(shares).length ? shares : undefined,
      }, me.id);
      if (saved) onSaved(saved, removal ? null : next.photo);
      else onDeleted();
    });
  }

  const note = post?.notes.find(n => n.by === me.id)?.text ?? "";
  const dirty = post && (removePhoto || Object.keys(shares).length ||
    Object.keys(changes(post, me.id, draft)).length);
  const sample = !dirty ? undefined : draft.once || original?.once ? t.ui.privatePhoto :
    draft.note !== undefined && draft.note !== note ? draft.note.trim() || t.ui.removedCaption : nameOf(draft.type);

  if (resume) return <fieldset data-draft={me.id} data-leave={sample} className={s.editor}>
    <Button kind="quiet" onClick={() => window.open("/", "_blank", "noopener,noreferrer")}>{t.login}</Button>
    <Button onClick={() => run(resume)}>{t.retry}</Button>
    <Button kind="quiet" data-editor-back="" onClick={() => setResume(undefined)}>{t.back}</Button>
  </fieldset>;

  if (retry) return retry;
  if (post && error === t.workoutGone) return <Gone back={onDeleted} />;

  const editing = post && !erase && !match;
  return <fieldset data-draft={me.id} data-leave={sample} data-hold={busy} className={s.editor} data-editing={!!editing} disabled={busy} aria-busy={busy}>
    <div className={s.bar}>
      <IconButton data-editor-back="" label={t.back} icon={ArrowLeft} onClick={back}/>
      {editing ? <>
        {post?.mine && <IconButton label={t.delete} icon={Trash2} onClick={() => setErase("workout")}/>}
        <PostingError error={error} />
        <Button busyLabel={busy ? c.saving : undefined} disabled={!!removing} onClick={() => submit(draft)}>{t.save}</Button>
      </> : <b>{name}</b>}
    </div>
    {post && !post.mine ? <>
      <div className={s.preview}><Photo photo={original}/></div>
      <Writing value={draft.note} change={note => update({ ...draft, note })}/>
    </> : erase === "private" ? <>
      <h2 role="alert">{c.privateNote}</h2>
      <Button onClick={() => submit(draft)}>{c.removeBoth}</Button>
      <Button kind="quiet" onClick={back}>{c.cancel}</Button>
    </> : erase && post ? <>
      <h2>{c.erase}</h2><p>{c.warning}</p>
      <PostingError error={error === t.saveFailed ? c.eraseFailed : error} />
      <Button kind="danger" busyLabel={busy ? c.saving : undefined} onClick={() => run(async () => {
        await removeWorkout(id, post.id, me.id);
        onDeleted();
      })}>{t.delete}</Button>
      <Button kind="quiet" onClick={back}>{c.cancel}</Button>
    </> : match ? <>
      {(preview || draft.photo) && <div className={s.preview}>
        {preview && <Photo photo={preview}/>}
        {draft.photo && <div className={preview && s.chosen} role="img" aria-label={c.photo}><Photo file={draft.photo}/></div>}
      </div>}
      <Writing value={draft.note} change={note => update({ ...draft, note })}/>
      {draft.photo && <Once draft={draft} update={update}/>}
      <p>{(attach ? c.tagged : c.logged)(namesOf(others, locale), nameOf(match.type), others.length)}</p>
      <h2>{c.same}</h2>
      <Button onClick={() => submit(draft, match)}>{omitted ? c.without(omitted) : attach ? draft.photo ? c.attach : c.yes : c.join(nameOf(match.type))}</Button>
      <Button kind="quiet" onClick={() => {
        const next = { ...draft, confirmed: [...draft.confirmed ?? [], match.id] };
        setError("");
        update(next);
        setMatches(matches.slice(1));
        if (matches.length === 1 && !(attach && draft.photo)) void submit(next);
      }}>{c.different}</Button>
    </> : <>
      <Picker draft={draft} update={update} original={post?.type}
        removing={removing?.by} cancel={() => ask(undefined)}
        toggle={togglePerson}
        photo={removePhoto ? undefined : original}
        onRemove={original && !removePhoto ? () => {
          update({ ...draft, photo: null });
          setRemovePhoto(true);
        } : undefined}
        locked={!!original?.seenBy.length && !draft.photo}
        replace={file => run(async () => {
          update({ ...draft, photo: await shrink(file) });
          setRemovePhoto(false);
        }, true)}
        choose={type => {
          const next = { ...draft, type };
          update(next);
          if (post) return;
          const options = candidates(posts, today, me.id, next);
          if (options.length) setMatches(options.map(post => post.id));
          else void submit(next);
        }}/>
      {post && <AlsoShare postId={post.id} changes={shares} stage={setShares}/>}
    </>}
    {busy && !editing && erase !== "workout" && <Loading>{c.saving}</Loading>}
    {!editing && erase !== "workout" && <PostingError error={error} />}
  </fieldset>;
}
