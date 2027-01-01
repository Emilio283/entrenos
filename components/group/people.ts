import type { Member } from "@/lib/domain/types";

export function participants(ids: string[], members: Member[]) {
  return ids.flatMap(id => members.filter(member => member.id === id));
}

export function namesOf(people: Member[], locale: string, first?: string) {
  const names = people.map(person => person.name);
  if (first) names.unshift(first);
  return new Intl.ListFormat(locale).format(names);
}
