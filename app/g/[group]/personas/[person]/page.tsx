import { notFound } from "next/navigation";
import { Screen } from "@/components/gallery/screen";
import { requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";
import { membersOf } from "@/lib/domain/visibility";

type Props = { params: Promise<{ group: string; person: string }> };

export default async function ProfilePage({ params }: Props) {
  const { group, person } = await params;
  const { state, me } = await requireMember(group);
  const member = membersOf(state, group).find(m => m.id === person);
  if (!member) notFound();
  return <Screen key={person} posts={postsIn(state, group, me.id)} member={member} />;
}
