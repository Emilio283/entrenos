import { notFound } from "next/navigation";
import { NewGroup } from "@/components/groups/editor";
import { requireMember } from "@/lib/access";
import { canCreate } from "@/lib/domain/groups";
import { groupsOf } from "@/lib/domain/visibility";
import { pageTitle } from "@/lib/page-title";

export function generateMetadata() {
  return pageTitle(t => t.groups.create);
}

export default async function NewGroupPage({ params }: PageProps<"/g/[group]/nuevo">) {
  const { group } = await params;
  const { state, me } = await requireMember(group);
  const email = state.people.find(person => person.id === me.id)?.email;
  if (!email || !canCreate(email, process.env.GROUP_CREATORS)) notFound();
  return <NewGroup home={"/g/" + encodeURIComponent(group)} names={groupsOf(state, email).map(item => item.name)} />;
}
