import type { Member } from "@/lib/domain/types";

export function participants(ids: string[], members: Member[]) {
  return ids.flatMap(id => members.filter(member => member.id === id));
}
