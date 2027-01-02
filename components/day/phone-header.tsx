import { useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { ProfileLink } from "@/components/gallery/profile-link";
import rows from "@/components/responses/responses.module.css";
import { ParticipantNames } from "@/components/group/participant-names";
import { useText } from "@/components/language";
import { Sheet } from "@/components/ui/sheet";
import type { Member } from "@/lib/domain/types";
import { namesOf } from "@/lib/text/names";
import s from "./day.module.css";

export type PeopleView = { open: boolean; toggle: (button: HTMLButtonElement) => void; onNavigate: () => void };

function usePeopleTitle(count: number) {
  const { t, locale } = useText();
  return t.groups.people + " · " + count.toLocaleString(locale);
}

export function PeopleRows({ people, onNavigate }: { people: Member[]; onNavigate?: () => void }) {
  return <>
    <h2>{usePeopleTitle(people.length)}</h2>
    {people.map(person => {
      const row = <><Avatar person={person} size={32} />{person.name}</>;
      return person.left ? <div className={rows.person} key={person.id}>{row}</div>
        : <ProfileLink className={rows.person} key={person.id} person={person.id} replace={!!onNavigate}
          onNavigate={onNavigate}>{row}</ProfileLink>;
    })}
  </>;
}

export function PhoneNames({ people, compact, view }: { people: Member[]; compact: boolean; view?: PeopleView }) {
  const { locale } = useText();
  const title = usePeopleTitle(people.length);
  const [open, setOpen] = useState(false);
  if (people.length < 2 || (!compact && people.length === 2)) return <ParticipantNames people={people} onNavigate={view?.onNavigate} />;
  const [first] = people;
  const more = people.length === 2 ? "+1" : namesOf(people, locale).slice(first.name.length).trimStart();
  return <>
    <ParticipantNames people={[first]} onNavigate={view?.onNavigate} />
    {view ? <button aria-expanded={view.open} aria-label={title} onClick={event => view.toggle(event.currentTarget)}> {more}</button>
      : <button aria-haspopup="dialog" aria-label={title} onClick={() => setOpen(true)}> {more}</button>}
    {!view && <Sheet kind="bottom" title={title} open={open} onClose={() => setOpen(false)}>
      <div className={s.participants}>
        <PeopleRows people={people} />
      </div>
    </Sheet>}
  </>;
}

type Props = { people: Member[]; type: string; date?: string; time?: string; view?: PeopleView };

export function PhoneHeader({ people, type, date, time, view }: Props) {
  const { locale } = useText();
  const measure = useRef<HTMLSpanElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const label = measure.current;
    if (!label) return;
    const line = label.parentElement!;
    const check = () => setCompact(label.getBoundingClientRect().width > line.getBoundingClientRect().width);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(line);
    observer.observe(label);
    return () => observer.disconnect();
  }, [people.length]);
  return <div className={s.details} data-two-line="">
    <div className={s.byline}>
      {people.length === 2 && <span ref={measure} aria-hidden className={s.measure}>{namesOf(people, locale)}</span>}
      <PhoneNames people={people} compact={compact} view={view} />
    </div>
    <small><span>{type}</span>{time && <time dateTime={date}> · {time}</time>}</small>
  </div>;
}
