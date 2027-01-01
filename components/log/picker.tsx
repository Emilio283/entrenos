import { useRef } from "react";
import { ArrowUpRight, Check, ImagePlus } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { useText } from "@/components/language";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { pickerTypes } from "./rules";
import type { PostPhoto } from "@/lib/domain/posts";
import type { Draft } from "@/lib/client/workouts";
import type { WorkoutType } from "@/lib/domain/types";
import { Photo } from "./photo";
import s from "./log.module.css";

export function Picker({ draft, update, choose, replace, photo, locked, original }: {
  draft: Draft;
  update: (draft: Draft) => void;
  choose: (type: WorkoutType) => void;
  replace: (file: File) => void;
  photo?: PostPhoto;
  locked: boolean;
  original?: WorkoutType;
}) {
  const { options, nameOf } = useTypes();
  const editing = original !== undefined;
  const input = useRef<HTMLInputElement>(null);
  const { t } = useText();
  const { me, members } = useGroup();
  const others = members.filter(person => person.id !== me.id);
  const { people } = draft;
  return <>
    <button className={s.preview} onClick={() => input.current?.click()} aria-label={t.camera.replace}>
      {photo || draft.photo ? <Photo file={draft.photo} photo={photo}/> : t.camera.none}
      <span><ImagePlus size={22} strokeWidth={1.75} aria-hidden/></span>
    </button>
    <input type="file" ref={input} hidden accept="image/*" onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) replace(file);
    }}/>
    {(photo || draft.photo) && <Once draft={draft} update={update} locked={locked}/>}
    {others.length > 0 && <>
      <h2>{t.camera.people}</h2>
      <div className={s.people}>
        {others.map(person => {
          const selected = people.includes(person.id);
          return <button key={person.id} aria-pressed={selected}
            onClick={() => update({ ...draft, people: selected
              ? people.filter(id => id !== person.id) : [...people, person.id] })}>
            <Avatar person={person} size={32}/>{person.name}
            {selected && <Check size={22} strokeWidth={1.75} aria-hidden/>}
          </button>;
        })}
      </div>
    </>}
    <div className={s.types}>
      {pickerTypes(options, original).map(type =>
        <button key={type} onClick={() => choose(type)}
          aria-pressed={editing ? type === draft.type : undefined}>
          {nameOf(type)}
          {editing ? type === draft.type && <Check size={22} strokeWidth={1.75} aria-hidden/>
            : <ArrowUpRight size={22} strokeWidth={1.75} aria-hidden/>}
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
