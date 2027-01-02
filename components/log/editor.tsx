"use client";

import { Gone, Loading } from "@/components/ui/feedback";
import { useLeave } from "@/components/ui/leave";
import { Confirmation } from "@/components/ui/confirmation";
import { frames, framePhoto, previousCount } from "./frame";
import { useLayoutEffect, useRef, useState } from "react";
import { useOverlayBack } from "@/components/ui/track-back";
import { useRefresh } from "@/components/ui/use-refresh";
import { ArrowLeft, Image as PhotoIcon, Trash2 } from "lucide-react";
import { useTypes } from "@/components/group/types";
import { namesOf } from "@/lib/text/names";
import { participants } from "@/components/group/people";
import { currentDay, useGroup } from "@/components/group/context";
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

export function Editor({ origin, page = false, posts, post, initial, onDraft, onBack, onSaved, onDeleted }: {
  origin?: DOMRect;
  posts: Post[];
  post?: Post;
  page?: boolean;
  initial?: Draft;
  onDraft?: (draft: Draft) => void;
  onBack: (draft: Draft) => void;
  onSaved: (post: Post, photo: Blob | null) => void;
  onDeleted: () => void;
}) {
  const { id, name, members, history, me, today, timeZone } = useGroup();
  const { t, locale } = useText();
  const c = t.camera;
  const input = useRef<HTMLInputElement>(null);
  const failure = useFailure();
  const refresh = useRefresh();
  const original = post?.photos.find(photo => photo.by === me.id);
  const { nameOf } = useTypes();
  const [draft, setDraft] = useState<Draft>(() => initial ?? {
    note: post!.notes.find(n => n.by === me.id)?.text,
    id: post!.id, people: post!.people, type: post!.type, photo: null, once: original?.once ?? false,
  });
  function update(next: Draft) {
    setDraft(next);
    if (!post) onDraft?.(next);
  }
  const [matches, setMatches] = useState(() =>
    initial?.photo ? candidates(posts, today, me.id, undefined, initial.confirmed).map(post => post.id) : []);
  const [asked, setAsked] = useState(false);
  const [shares, setShares] = useState<Record<string, boolean>>({});
  const [erase, setErase] = useState<"workout" | "private">();
  const [removing, ask] = useState<PostPhoto>();
  const [confirmedPhotos, setConfirmedPhotos] = useState<PostPhoto[]>([]);
  const [removePhoto, setRemovePhoto] = useState(false);
  const form = useRef<HTMLFieldSetElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const lock = useRef(false);
  useLayoutEffect(() => {
    const node = form.current;
    node?.querySelector("button")?.focus({ preventScroll: true });
    const preview = node?.querySelector<HTMLElement>("." + s.preview);
    const animation = preview && framePhoto(preview, origin);
    return () => animation?.cancel();
  }, [origin]);

  function finish(saved: Post, file: Blob | null) {
    const preview = form.current?.querySelector<HTMLElement>("." + s.preview);
    frames.set(saved, {
      offset: preview && form.current ? form.current.clientHeight - preview.offsetHeight : undefined,
      previous: previousCount(posts, saved, me.id, !!post),
    });
    onSaved(saved, file);
  }
  const { save, recovery } = useSubmit(posts, finish, onDeleted);
  const [resume, setResume] = useState<() => Promise<void>>();
  const [pending, setPending] = useState<"image" | "save">();
  const busy = !!pending;
  const [error, setError] = useState("");
  const match = posts.find(post => post.id === matches[0] && post.date === today);
  const attach = match?.people.includes(me.id);
  const preview = match?.photos.find(photo => !photo.once);
  const others = participants(match?.people.filter(id => id !== me.id) ?? [], history);
  const omitted = match && namesOf(participants(missingCompanions(match, draft, me.id), members), locale);
  const leave = useLeave();
  // eslint-disable-next-line react-hooks/refs -- run reads its lock only when a button is pressed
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
    if (lock.current) return;
    lock.current = true;
    setResume(undefined);
    setPending(image ? "image" : "save");
    setError("");
    try {
      await action();
    } catch (err) {
      if (saveRecovery(err) === "login") {
        setResume(() => action);
      } else if (err instanceof RequestError && err.code === "private_note") {
        setErase("private");
      } else if (err instanceof RequestError && (err.code === "same_day" || err.code === "day_changed")) {
        setMatches(err.matches);
        setAsked(true);
        refresh();
      } else {
        if (err instanceof RequestError && err.code === "type_removed")
          update({ ...draft, type: post?.type ?? "otro" });
        setError(failure(err, image));
      }
    } finally {
      lock.current = false;
      setPending(undefined);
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
      if (target && target.date !== currentDay(today, timeZone)) {
        setMatches([]);
        await refresh({ keepDraft: true });
        return;
      }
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
      if (saved) finish(saved, removal ? null : next.photo);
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

  const saving = pending === "save" ? c.saving : undefined;
  const photoForm = !post && !match && !!draft.photo;
  return <fieldset ref={form} data-draft={me.id} data-leave={sample} data-hold={busy} className={s.editor} data-photo-form={photoForm || undefined} disabled={busy} aria-busy={busy}>
    <div className={s.bar}>
      <IconButton data-editor-back="" label={t.back} icon={ArrowLeft} onClick={back}/>
      <b>{name}</b>
      {post?.mine && <IconButton ref={trigger} label={t.delete} icon={Trash2} onClick={() => setErase("workout")}/>}
      {photoForm && <IconButton label={c.replace} icon={PhotoIcon} onClick={() => input.current?.click()}/>}
    </div>
    {erase && post ? <Confirmation title={erase === "private" ? c.privateNote : c.erase}
      cancelLabel={c.cancel} confirmLabel={erase === "private" ? c.removeBoth : t.delete}
      returnFocus={trigger} onCancel={back} busyLabel={saving} error={erase === "workout" && error === t.saveFailed ? c.eraseFailed : error}
      onConfirm={() => erase === "private" ? submit(draft) : run(async () => {
        await removeWorkout(id, post.id, me.id);
        onDeleted();
      })}>
      {erase === "workout" && <p>{c.warning}</p>}
    </Confirmation> : post && !post.mine ? <>
      <div className={s.preview}><Photo photo={original}/></div>
      <Writing value={draft.note} change={note => update({ ...draft, note })}/>
    </> : match ? <>
      {(draft.photo || preview) && <div className={s.preview}>
        {draft.photo ? <Photo file={draft.photo}/> : <Photo photo={preview}/>}
      </div>}
      <Writing value={draft.note} change={note => update({ ...draft, note })}/>
      {draft.photo && <Once draft={draft} update={update}/>}
      <p className={s.match}>
        {draft.photo && preview && <span><Photo photo={preview}/></span>}
        {(attach ? c.tagged : c.logged)(namesOf(others, locale), nameOf(match.type), others.length)}
      </p>
      <h2>{c.same}</h2>
      <Button onClick={() => submit(draft, match)}>{omitted ? c.without(omitted) : attach ? draft.photo ? c.attach : c.yes : c.join(nameOf(match.type))}</Button>
      <Button kind="quiet" onClick={() => {
        const next = { ...draft, confirmed: [...draft.confirmed ?? [], match.id] };
        setError("");
        update(next);
        setMatches(matches.slice(1));
        if (matches.length === 1 && (asked || !(attach && draft.photo))) void submit(next);
      }}>{c.different}</Button>
    </> : <>
      <Picker page={page} input={input} saving={!post && !!saving} draft={draft} update={update} original={post?.type}
        removing={removing?.by} cancel={() => ask(undefined)} toggle={togglePerson}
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
    {busy && (match || pending === "image") && <Loading>{c.saving}</Loading>}
    {!erase && (post ? <div className={s.save}>
      <PostingError reserve error={error}/>
      <Button disabled={!!removing} busyLabel={saving} onClick={() => submit(draft)}>{t.save}</Button>
    </div> : <PostingError error={error}/>)}
  </fieldset>;
}
