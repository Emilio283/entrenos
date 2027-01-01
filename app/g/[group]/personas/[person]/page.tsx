import { notFound } from "next/navigation";
import { Account } from "@/components/people/account";
import { profileAccount } from "@/components/people/profile-account";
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
  const account = profileAccount(person, state.people.find(p => p.id === me.id));
  return <Screen key={person} posts={postsIn(state, group, me.id)} member={member}>
    {account && <Account {...account} />}
  </Screen>;
}
