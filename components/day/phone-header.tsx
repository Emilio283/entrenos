import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ParticipantNames } from "@/components/group/participant-names";
import { useText } from "@/components/language";
import { Sheet } from "@/components/ui/sheet";
import type { Member } from "@/lib/domain/types";
import { namesOf } from "@/lib/text/names";
import s from "./day.module.css";

const narrow = () => window.matchMedia("(width < 480px)");

function subscribe(update: () => void) {
  const media = narrow();
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function usePhoneHeader() {
  return useSyncExternalStore(subscribe, () => narrow().matches, () => false);
}

export function PhoneNames({ people, compact }: { people: Member[]; compact: boolean }) {
  const { t, locale } = useText();
  const [open, setOpen] = useState(false);
  if (people.length < 2 || (!compact && people.length === 2)) return <ParticipantNames people={people} />;
  const [first] = people;
  const more = compact ? "+" + (people.length - 1).toLocaleString(locale)
    : namesOf(people, locale).slice(first.name.length).trimStart();
  return <>
    <ParticipantNames people={[first]} />
    <button aria-haspopup="dialog" aria-label={t.groups.people + " " + more} onClick={() => setOpen(true)}> {more}</button>
    <Sheet kind="bottom" title={t.groups.people} open={open} onClose={() => setOpen(false)}>
      <div className={s.participants}>
        {people.map(person => <ParticipantNames key={person.id} people={[person]} />)}
      </div>
    </Sheet>
  </>;
}

type Props = { people: Member[]; type: string; date: string; time: string };

export function PhoneHeader({ people, type, date, time }: Props) {
  const { locale } = useText();
  const measure = useRef<HTMLSpanElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const label = measure.current!;
    const line = label.parentElement!;
    const check = () => setCompact(label.getBoundingClientRect().width > line.getBoundingClientRect().width);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(line);
    observer.observe(label);
    return () => observer.disconnect();
  }, []);
  return <div className={s.details}>
    <div className={s.byline}>
      <span ref={measure} aria-hidden className={s.measure}>{namesOf(people, locale)}</span>
      <PhoneNames people={people} compact={compact} />
    </div>
    <small><span>{type}</span><time dateTime={date}> · {time}</time></small>
  </div>;
}
