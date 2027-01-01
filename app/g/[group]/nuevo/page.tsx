import { notFound } from "next/navigation";
import { Destination } from "@/components/dashboard/sidebar";
import { NewGroup } from "@/components/groups/editor";
import { requireMember } from "@/lib/access";
import { canCreate } from "@/lib/domain/groups";
import { groupsOf } from "@/lib/domain/visibility";

export default async function NewGroupPage({ params }: PageProps<"/g/[group]/nuevo">) {
  const { group } = await params;
  const { state, me } = await requireMember(group);
  const email = state.people.find(person => person.id === me.id)?.email;
  if (!email || !canCreate(email, process.env.GROUP_CREATORS)) notFound();
  return <Destination place="create">
    <NewGroup home={"/g/" + encodeURIComponent(group)} names={groupsOf(state, email).map(item => item.name)} />
  </Destination>;
}
