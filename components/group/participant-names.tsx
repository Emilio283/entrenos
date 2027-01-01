import Link from "next/link";
import { useText } from "@/components/language";
import type { Member } from "@/lib/domain/types";
import { namesOf } from "@/lib/text/names";
import { useGroup } from "./context";

export function ParticipantNames({ people }: { people: Member[] }) {
  const { id } = useGroup();
  const { locale } = useText();
  const [first, second] = people;
  if (!first) return null;
  const label = namesOf(people, locale);
  const root = `/g/${encodeURIComponent(id)}/personas/`;
  const link = (person: Member) => <Link href={root + encodeURIComponent(person.id)}>{person.name}</Link>;
  const tail = label.slice(first.name.length);
  return <>
    {link(first)}
    {people.length === 2 ? <>{tail.slice(0, -second.name.length)}{link(second)}</> : tail}
  </>;
}
