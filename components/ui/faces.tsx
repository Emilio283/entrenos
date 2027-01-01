import { Avatar } from "@/components/avatar";
import type { Member } from "@/lib/domain/types";

export function Faces({ people }: { people: Member[] }) {
  return people.slice(0, 3).map((person) => <Avatar key={person.id} person={person} size={32} />);
}
