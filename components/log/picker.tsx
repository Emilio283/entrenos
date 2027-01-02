import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import Image from "next/image";
import { Check, Image as PhotoIcon, Plus, X } from "lucide-react";
import { useOverlayBack } from "@/components/ui/track-back";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Avatar } from "@/components/avatar";
import { useText } from "@/components/language";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { pickerTypes } from "./rules";
import type { PostPhoto } from "@/lib/domain/posts";
import type { Draft } from "@/lib/client/workouts";
import type { WorkoutType } from "@/lib/domain/types";
import { Writing } from "./writing";
import { Photo } from "./photo";
import s from "./log.module.css";

type Focusable = Pick<HTMLElement, "focus">;

export function focusParticipant(previous: { current?: string }, removing: string | undefined,
  cancel: Focusable | null, participant: (id: string) => Focusable | undefined) {
  if (removing) cancel?.focus();
  else if (previous.current) participant(previous.current)?.focus();
  previous.current = removing;
}

export function Picker({ input, draft, update, removing, cancel, toggle, choose, replace, photo, locked, original, onRemove }: {
  input: RefObject<HTMLInputElement | null>;
  draft: Draft;
  update: (draft: Draft) => void;
  removing?: string;
  cancel: () => void;
  toggle: (person: string) => void;
  choose: (type: WorkoutType) => void;
  replace: (file: File) => void;
  photo?: PostPhoto;
  onRemove?: () => void;
  locked: boolean;
  original?: WorkoutType;
}) {
  const { options, nameOf, pictureOf } = useTypes();
  const editing = original !== undefined;
  const [zoom, setZoom] = useState(false);
  const selectedPhoto = !editing && draft.photo;
  const { t } = useText();
  const { me, members } = useGroup();
  const others = members.filter(person => person.id !== me.id && !("left" in person && person.left));
  const { people } = draft;
  const person = others.find(p => p.id === removing);
  const previous = useRef<string>(undefined);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  useLayoutEffect(() => {
    focusParticipant(previous, person?.id, cancelButton.current, id => buttons.current.get(id));
  }, [person?.id]);
  return <>
    <div className={s.preview}>
      <button className={s.replace} aria-label={selectedPhoto ? t.camera.enlarge : t.camera.replace}
        onClick={() => selectedPhoto ? setZoom(true) : input.current?.click()}>
        <Photo file={draft.photo} photo={photo} url={pictureOf(draft.type)} contain={!!(photo || draft.photo)}/>
        {editing ? <PhotoIcon size={22} strokeWidth={1.75} aria-hidden/>
          : !photo && !draft.photo && <Plus size={22} strokeWidth={1.75} aria-hidden/>}
      </button>
      {onRemove && <IconButton className={s.remove} label={t.camera.removePhoto} icon={X} onClick={onRemove}/>}
    </div>
    {zoom && selectedPhoto && <Zoom file={selectedPhoto} close={() => setZoom(false)}/>}
    <Writing value={draft.note} change={note => update({ ...draft, note })}/>
    <input type="file" ref={input} hidden accept="image/*" onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) replace(file);
    }}/>
    {!editing && draft.once && !draft.photo ? <div className={s.once} role="status">{t.camera.chooseAgain}</div>
      : (photo || draft.photo) && <Once draft={draft} update={update} locked={locked}/>}
    {person ? <div className={s.confirm} role="group" aria-label={person.name}>
      <Avatar person={person} size={34}/>
      <div><b>{person.name}</b><small role="status">{t.camera.theirPhoto}</small></div>
      <Button ref={cancelButton} kind="quiet" onClick={cancel}>{t.camera.cancel}</Button>
      <Button kind="quiet" className={s.danger} onClick={() => toggle(person.id)}>{t.camera.removePerson}</Button>
    </div> : others.length > 0 && <div className={s.people}>
      <b>{t.camera.people}</b>
      {others.map(person => {
        const selected = people.includes(person.id);
        return <button key={person.id} ref={node => {
          if (node) buttons.current.set(person.id, node);
          else buttons.current.delete(person.id);
        }} aria-label={person.name} aria-pressed={selected}
          onClick={() => toggle(person.id)}>
          <Avatar person={person} size={34}/>
          {selected && !selectedPhoto && <Check size={22} strokeWidth={1.75} aria-hidden/>}
        </button>;
      })}
    </div>}
    {selectedPhoto && <h3>{t.home.activity}</h3>}
    <div className={s.types} onPointerDown={event => {
      if (document.activeElement instanceof HTMLTextAreaElement) event.preventDefault();
    }}>
      {pickerTypes(options, original).map(type =>
        <button key={type} onClick={() => choose(type)}
          aria-pressed={editing ? type === draft.type : undefined}>
          <Image unoptimized src={pictureOf(type)} alt="" width={selectedPhoto ? 34 : 32} height={selectedPhoto ? 34 : 32}/>
          {nameOf(type)}
        </button>)}
    </div>
  </>;
}

export function Once({ draft, update, locked }: {
  draft: Draft; update: (draft: Draft) => void; locked?: boolean;
}) {
  const { t: { camera: c } } = useText();
  return <>
    <label className={s.once}>{c.once}
      <input type="checkbox" role="switch" checked={draft.once} disabled={locked}
        onChange={() => update({ ...draft, once: !draft.once })}/>
    </label>
    {locked && <small>{c.locked}</small>}
  </>;
}

function Zoom({ file, close }: { file: Blob; close: () => void }) {
  const { t } = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  useOverlayBack(close);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className={s.zoom} aria-label={t.camera.photo}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}
    onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}
    onClick={event => event.stopPropagation()}>
    <button aria-label={t.ui.close} onClick={close}>
      <Photo file={file} contain/>
      <X size={22} strokeWidth={1.75} aria-hidden/>
    </button>
  </dialog>;
}
