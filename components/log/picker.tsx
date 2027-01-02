import { List } from "@/components/ui/list";
import { Switch } from "@/components/ui/switch";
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

export function Picker({ page, photoButton, input, saving, attempted, photoOnly, draft, update, removing, cancel, toggle, choose, photo, locked, original, onRemove }: {
  photoButton?: RefObject<HTMLButtonElement | null>;
  input: RefObject<HTMLInputElement | null>;
  saving: boolean;
  attempted?: boolean;
  photoOnly?: boolean;
  draft: Draft;
  update: (draft: Draft) => void;
  removing?: string;
  cancel: () => void;
  toggle: (person: string) => void;
  choose: (type: WorkoutType) => void;
  photo?: PostPhoto;
  onRemove?: () => void;
  locked: boolean;
  page?: boolean;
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
  const types = pickerTypes(options, original);
  const person = others.find(p => p.id === removing);
  const previous = useRef<string>(undefined);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  useLayoutEffect(() => {
    focusParticipant(previous, person?.id, cancelButton.current, id => buttons.current.get(id));
  }, [person?.id]);
  return <>
    <div className={s.preview}>
      <button ref={photoButton} data-press="" className={s.replace} aria-label={selectedPhoto ? t.camera.enlarge : t.camera.replace}
        onClick={() => selectedPhoto ? setZoom(true) : input.current?.click()}>
        <Photo file={draft.photo} photo={photo} url={pictureOf(draft.type)} contain={!!(photo || draft.photo)}/>
        {editing ? <PhotoIcon size={22} strokeWidth={1.75} aria-hidden/>
          : !photo && !draft.photo && <Plus size={22} strokeWidth={1.75} aria-hidden/>}
      </button>
      {onRemove && <IconButton className={s.remove} label={t.camera.removePhoto} icon={X} onClick={onRemove}/>}
    </div>
    {zoom && selectedPhoto && <Zoom file={selectedPhoto} close={() => setZoom(false)}/>}
    <div className={s.fields} inert={photoOnly}>
      <Writing value={draft.note} change={note => update({ ...draft, note })}/>
      {!editing && draft.once && !draft.photo && !draft.attempt ? <div className={s.once} role="status">{t.camera.chooseAgain}</div>
        : (photo || draft.photo) && <Once draft={draft} update={update} locked={locked}/>}
      {person ? <div className={s.confirm} role="group" aria-label={person.name}>
        <Avatar person={person} size={34}/>
        <div><b>{person.name}</b><small role="status">{t.camera.theirPhoto}</small></div>
        <Button ref={cancelButton} kind="quiet" onClick={cancel}>{t.camera.cancel}</Button>
        <Button kind="quiet" className={s.danger} onClick={() => toggle(person.id)}>{t.camera.removePerson}</Button>
      </div> : others.length > 4 ? <>
        <b>{t.camera.people}</b>
        <List names={others.map(p => p.name)} selected={others.map(p => people.includes(p.id))}>
          {others.map(p => <Button kind="row" key={p.id} aria-pressed={people.includes(p.id)} onClick={() => toggle(p.id)}>
            <Avatar person={p} size={34}/><span>{p.name}</span>
            {people.includes(p.id) && <Check size={22} strokeWidth={1.75} aria-hidden/>}
          </Button>)}
        </List>
      </> : others.length > 0 && <div className={s.people}>
        <b>{t.camera.people}</b>
        {others.map(person => {
          const selected = people.includes(person.id);
          return <button data-press="" key={person.id} ref={node => {
            if (node) buttons.current.set(person.id, node);
            else buttons.current.delete(person.id);
          }} aria-label={person.name} aria-pressed={selected}
            onClick={() => toggle(person.id)}>
            <Avatar person={person} size={34}/>
          </button>;
        })}
      </div>}
      {selectedPhoto && <h3>{t.home.activity}</h3>}
      <div onPointerDown={event => {
        if (document.activeElement instanceof HTMLTextAreaElement && event.target instanceof Element && event.target.closest("button")) event.preventDefault();
      }}>
        <List page={page} names={types.map(type => nameOf(type))} preview={8} className={s.types}>{types.map(type =>
          <button data-press="" aria-busy={saving && type === draft.type} key={type} onClick={() => choose(type)}
            aria-pressed={editing || attempted ? type === draft.type : undefined}>
            <Image unoptimized src={pictureOf(type)} alt="" width={selectedPhoto ? 34 : 32} height={selectedPhoto ? 34 : 32}/>
            <span>{saving && type === draft.type ? t.camera.saving : nameOf(type)}</span>
          </button>)}</List>
      </div>
    </div>
  </>;
}

export function Once({ draft, update, locked }: {
  draft: Draft; update: (draft: Draft) => void; locked?: boolean;
}) {
  const { t: { camera: c } } = useText();
  return <>
    <Switch large label={c.once} checked={draft.once} disabled={locked}
      onChange={once => update({ ...draft, once })}/>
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
