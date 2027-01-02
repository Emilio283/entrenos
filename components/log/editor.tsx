"use client";

import { Gone, Loading } from "@/components/ui/feedback";
import { SheetStep } from "@/components/ui/sheet";
import { useLeave } from "@/components/ui/leave";
import { Confirmation } from "@/components/ui/confirmation";
import { frames, framePhoto, previousCount } from "./frame";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
import { editWorkout, removeWorkout, RequestError, type Changes, type Draft } from "@/lib/client/workouts";
import { candidates, changes, committed, missingCompanions, privateNote } from "./rules";
import { shrink } from "@/lib/client/image";
import { Photo, PostingError, useFailure } from "./photo";
import { Writing } from "./writing";
import { saveRecovery, submitDraft } from "./submit";
import { Once, Picker } from "./picker";
import s from "./log.module.css";

export function watchVersions(node: HTMLDivElement | null) {
  if (!node) return;
  const update = () => node.toggleAttribute("data-more", node.scrollHeight - node.scrollTop > node.clientHeight + 1);
  const observer = new ResizeObserver(update);
  observer.observe(node);
  for (const child of node.children) observer.observe(child);
  node.addEventListener("scroll", update);
  return () => {
    observer.disconnect();
    node.removeEventListener("scroll", update);
  };
}

export function TextVersion({ label, text }: { label: string; text: string }) {
  const { t } = useText();
  const [expanded, expand] = useState(false);
  const [clipped, clip] = useState(false);
  const measure = useCallback((node: HTMLParagraphElement | null) => {
    if (!node) return;
    let frame = 0;
    // A frame later: the button changes the height that is being observed.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => clip(node.scrollHeight > node.clientHeight + 1));
    });
    observer.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return <>
    <strong>{label}{clipped &&
      <button type="button" data-press="" aria-expanded={expanded} onClick={() => expand(!expanded)}>
        {expanded ? t.dashboard.collapse : t.more}
      </button>}
    </strong>
    <p ref={expanded ? undefined : measure} className={expanded ? undefined : s.limited}>{text}</p>
  </>;
}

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
  const [base, setBase] = useState(post);
  const [conflict, setConflict] = useState<string>();
  const note = base?.notes.find(n => n.by === me.id)?.text ?? "";
  const [draft, setDraft] = useState<Draft>(() => initial ?? {
    note: note || undefined,
    id: post!.id, people: post!.people, type: post!.type, photo: null, once: original?.once ?? false,
  });
  function store(next: Draft) {
    setError("");
    setDraft(next);
    if (!post) onDraft?.(next);
  }
  const [matches, setMatches] = useState(() => {
    if (initial?.attempt) return initial.attempt.target ? [initial.attempt.target] : [];
    return initial?.photo ? candidates(posts, today, me.id, undefined, initial.confirmed).map(post => post.id) : [];
  });
  const [asked, setAsked] = useState(false);
  const [shares, setShares] = useState<Record<string, boolean>>({});
  const [erase, setErase] = useState<"workout" | "private">();
  const [removing, ask] = useState<PostPhoto>();
  const [confirmedPhotos, setConfirmedPhotos] = useState<PostPhoto[]>([]);
  const [removePhoto, setRemovePhoto] = useState(false);
  const form = useRef<HTMLFieldSetElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const photoButton = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const lock = useRef(false);
  const firstChoice = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (conflict !== undefined) firstChoice.current?.focus({ preventScroll: true });
  }, [conflict]);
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
  const [retryEdit, setRetryEdit] = useState<() => Promise<void>>();
  const [resume, setResume] = useState<() => Promise<void>>();
  const [pending, setPending] = useState<"image" | "save">();
  const busy = !!pending;
  const [error, setError] = useState("");
  const [beforeRefresh, setBeforeRefresh] = useState<Post[]>();
  const attempt = draft.attempt;
  const locked = !!attempt || !!retryEdit;
  function update(next: Draft) {
    if (!locked) store(next);
  }
  const saved = attempt && committed(posts, draft, me.id, attempt.target);
  const refreshed = !!beforeRefresh && beforeRefresh !== posts;
  const chooseAgain = !!attempt?.missingPhoto && !saved && (!attempt.target || refreshed);
  const warning = attempt?.attached ? c.attached : locked ? c.uncertain : "";
  const message = error || (chooseAgain ? c.chooseAgain : refreshed || saved ? "" : warning);
  const match = posts.find(post => post.id === matches[0] && (attempt || post.date === today));
  const attach = match?.people.includes(me.id);
  const preview = match?.photos.find(photo => !photo.once);
  const others = participants(match?.people.filter(id => id !== me.id) ?? [], history);
  const omitted = match && namesOf(participants(missingCompanions(match, draft, me.id), members), locale);
  const leave = useLeave();
  function back() {
    if (locked || (!post && error === t.saveFailed)) return leave(() => onBack(draft));
    setError("");
    if (erase) {
      if (erase === "private") setRemovePhoto(false);
      setErase(undefined);
    } else if (match) setMatches([]);
    else leave(() => onBack(draft));
  }
  useOverlayBack(() => {
    if (busy) return;
    if (resume) setResume(undefined);
    else back();
  }, page);
  if (post && !post.mine && !original) return null;

  async function run(action: () => Promise<void>, image = false, request?: Draft) {
    if (lock.current) return;
    lock.current = true;
    setResume(undefined);
    setPending(image ? "image" : "save");
    if (!request || locked) setError("");
    try {
      if (request && globalThis.navigator?.onLine === false) {
        if (!locked) setError(t.saveFailed);
        return;
      }
      await action();
    } catch (err) {
      if (post && err instanceof RequestError && err.code === "note_changed" && err.savedNote !== undefined) {
        setRetryEdit(undefined);
        setConflict(err.savedNote);
        return;
      }
      const mode = saveRecovery(err);
      if (request && (mode === "retry" || (mode === "attached" && !post))) {
        if (post) setRetryEdit(() => action);
        else store({ ...request, attempt: { ...request.attempt, attached: mode === "attached" } });
        return;
      }
      if (request) {
        setRetryEdit(undefined);
        // Being signed out on a retry says nothing about whether the earlier try was stored.
        if (!post) store({ ...request, attempt: mode === "login" ? attempt : undefined });
      }
      if (mode === "login") {
        if (request && !erase) setError(t.login);
        else setResume(() => action);
      } else if (err instanceof RequestError && err.code === "private_note") {
        setErase("private");
      } else if (err instanceof RequestError && (err.code === "same_day" || err.code === "day_changed")) {
        setError("");
        setMatches(err.matches);
        setAsked(true);
        refresh();
      } else {
        if (err instanceof RequestError && err.code === "type_removed")
          store({ ...draft, attempt: undefined, type: post?.type ?? "otro" });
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

  function submit(next: Draft, target?: Post, expectedNote = note) {
    if (retryEdit) return run(retryEdit, false, next);
    const removal = erase === "private" ? "both" : removePhoto ? "photo" : undefined;
    if (post && removal === "photo" && privateNote(post, me.id, next)) {
      if (!lock.current) setErase("private");
      return;
    }
    const request = target && !next.attempt ? { ...next, attempt: { target: target.id, date: target.date } } : next;
    return run(async () => {
      if (!attempt && target && target.date !== currentDay(today, timeZone)) {
        setMatches([]);
        await refresh({ keepDraft: true });
        return;
      }
      if (!post) {
        onDraft?.({ ...request, attempt: request.attempt ?? {} });
        const saved = await submitDraft(id, me.id, request);
        return finish(saved, attempt ? null : next.photo);
      }
      const patch: Changes = !post.mine ? { note: next.note ?? "" } : {
        ...changes(base ?? post, me.id, next, removal),
        removePhotos: confirmedPhotos.length ? confirmedPhotos.map(p => p.id) : undefined,
        shares: Object.keys(shares).length ? shares : undefined,
      };
      if (expectedNote !== note) patch.note ??= next.note ?? "";
      if (patch.note !== undefined) patch.expectedNote = expectedNote;
      const saved = await editWorkout(id, post.id, patch, me.id);
      if (saved) finish(saved, removal ? null : next.photo);
      else onDeleted();
    }, false, request);
  }

  const dirty = post && (removePhoto || Object.keys(shares).length ||
    Object.keys(changes(base ?? post, me.id, draft)).length);
  const sample = !dirty ? undefined : draft.once || original?.once ? t.ui.privatePhoto :
    draft.note !== undefined && draft.note !== note ? draft.note.trim() || t.ui.removedCaption : nameOf(draft.type);

  if (resume) return <fieldset data-draft={me.id} data-leave={sample} className={s.editor}>
    <Button kind="quiet" onClick={() => window.open("/", "_blank", "noopener,noreferrer")}>{t.login}</Button>
    <Button onClick={() => run(resume)}>{t.retry}</Button>
    <Button kind="quiet" data-editor-back="" onClick={() => setResume(undefined)}>{t.back}</Button>
  </fieldset>;

  if (post && error === t.workoutGone) return <SheetStep title={t.workoutGone} onClose={onDeleted}>
    <Gone back={onDeleted} draft={draft.note ?? ""} />
  </SheetStep>;

  if (base && conflict !== undefined) {
    const deleting = erase === "private" || (removePhoto && !draft.note?.trim());
    const title = deleting ? c.deleteBoth : c.noteChanged;
    const deletingPhoto = deleting || removePhoto;
    const destructive = deletingPhoto || !draft.note?.trim();
    function cancel() {
      setConflict(undefined);
      if (deletingPhoto) {
        setRemovePhoto(false);
        setErase(undefined);
      }
    }
    return <SheetStep title={title} onClose={cancel}>
      <section className={s.conflict} data-draft={me.id}>
        <div className={s.versions} ref={watchVersions}>
          <h2 role="alert">{title}</h2>
          {deleting ? <p>{c.changedBeforeDelete}</p> :
            <TextVersion label={c.yourText} text={draft.note?.trim() ? draft.note : c.noText} />}
          <TextVersion label={c.savedText} text={conflict || c.noText} />
        </div>
        <Button kind="quiet" ref={firstChoice} onClick={deletingPhoto ? cancel : () => {
          setBase({ ...base, notes: [{ by: me.id, text: conflict }] });
          store({ ...draft, note: conflict });
          setConflict(undefined);
        }}>{deletingPhoto ? c.cancel : c.useSaved}</Button>
        <Button kind={destructive ? "danger" : "primary"} onClick={() => {
          setConflict(undefined);
          return submit(draft, undefined, conflict);
        }}>{deleting ? c.removeBoth : removePhoto ? c.removeAndSave : destructive ? c.deleteText : c.saveMine}</Button>
      </section>
    </SheetStep>;
  }

  const saving = pending === "save" ? c.saving : undefined;
  const retry = locked || error === t.saveFailed || error === t.login;
  const action = !match ? t.save : omitted ? c.without(omitted) :
    attach ? draft.photo ? c.attach : c.yes : c.join(nameOf(match.type));
  function primary() {
    if (saved) return finish(saved, null);
    if (chooseAgain) return input.current?.click();
    if (attempt?.attached || attempt?.missingPhoto) return run(async () => {
      if (await refresh() && attempt.missingPhoto) setBeforeRefresh(posts);
    });
    setBeforeRefresh(undefined);
    return submit(draft, match);
  }

  const submitButton = <div className={s.save}>
    <PostingError reserve error={message}/>
    <Button ref={saveButton} disabled={!!removing} busyLabel={saving} onClick={primary}>
      {saved ? c.viewSaved : chooseAgain ? c.choose : retry ? t.retry : action}
    </Button>
  </div>;
  const photoForm = !post && !match && !!draft.photo;
  return <fieldset ref={form} data-draft={me.id} data-leave={sample} data-hold={busy} className={s.editor} data-photo-form={photoForm || undefined} disabled={busy} aria-busy={busy}>
    <div className={s.bar}>
      <IconButton data-editor-back="" label={t.back} icon={ArrowLeft} onClick={back}/>
      <b>{name}</b>
      {post?.mine && <IconButton disabled={locked} ref={deleteButton} label={t.delete} icon={Trash2} onClick={() => setErase("workout")}/>}
      {photoForm && <IconButton disabled={locked} label={c.replace} icon={PhotoIcon} onClick={() => input.current?.click()}/>}
    </div>
    <input type="file" ref={input} hidden accept="image/*" disabled={locked && !chooseAgain} onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file || (locked && !chooseAgain)) return;
      return run(async () => {
        const photo = await shrink(file);
        if (chooseAgain) store({ ...draft, photo, attempt: { target: attempt.target, date: attempt.date } });
        else update({ ...draft, photo });
        setRemovePhoto(false);
      }, true);
    }}/>
    <div className={s.fields} inert={locked && !erase && !(chooseAgain && !match)}>
      {erase && post ? <Confirmation title={erase === "private" ? c.privateNote : c.erase}
        cancelLabel={c.cancel} confirmLabel={erase === "private" ? c.removeBoth : t.delete}
        returnFocus={erase === "private" ? saveButton : deleteButton} onCancel={back} busyLabel={saving}
        error={erase === "workout" && error === t.saveFailed ? c.eraseFailed : message}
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
      </> : <>
        <Picker photoOnly={chooseAgain} page={page} input={input} saving={!post && !retry && !!saving} attempted={retry} draft={draft} update={update} original={post?.type}
          removing={removing?.by} cancel={() => ask(undefined)} toggle={togglePerson}
          photoButton={photoButton} photo={removePhoto ? undefined : original}
          onRemove={original && !removePhoto ? () => {
            update({ ...draft, photo: null });
            setRemovePhoto(true);
            (photoButton.current ?? saveButton.current)?.focus({ preventScroll: true });
          } : undefined}
          locked={!!original?.seenBy.length && !draft.photo}
          choose={type => {
            const next = { ...draft, type };
            update(next);
            if (post) return;
            const options = candidates(posts, today, me.id, next);
            if (options.length) setMatches(options.map(post => post.id));
            else void submit(next);
          }}/>
        {post && <AlsoShare postId={post.id} changes={shares} stage={value => { setError(""); setShares(value); }}/>}
      </>}
    </div>
    {pending === "image" && <Loading>{c.saving}</Loading>}
    {!erase && (post || match || retry ? submitButton : <PostingError error={error}/>)}
    {match && (
      <Button disabled={locked} kind="quiet" onClick={() => {
        const next = { ...draft, confirmed: [...draft.confirmed ?? [], match.id] };
        update(next);
        setMatches(matches.slice(1));
        if (matches.length === 1 && (asked || !(attach && draft.photo))) void submit(next);
      }}>{c.different}</Button>
    )}
  </fieldset>;
}
