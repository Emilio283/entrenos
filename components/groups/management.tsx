import { requireAdmin } from "@/lib/access";
import { membersOf } from "@/lib/domain/visibility";
import { Admin } from "./admin";

export async function Management({ id }: { id: string }) {
  const { state, group, email } = await requireAdmin(id);
  const people = membersOf(state, id).map(member => {
    const address = state.people.find(person => person.id === member.id)?.email ?? null;
    return { ...member, email: address, admin: address?.toLowerCase() === email };
  });
  return <Admin id={id} name={group.name} people={people} listed={people.some(person => person.admin)} />;
}
