import Link from "next/link";
import { notFound } from "next/navigation";
import { Account } from "@/components/people/account";
import { profileAccount } from "@/components/people/profile-account";
import { Screen } from "@/components/gallery/screen";
import { requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";
import { membersOf, sharedGroups } from "@/lib/domain/visibility";

type Props = { params: Promise<{ group: string; person: string }> };

export default async function ProfilePage({ params }: Props) {
  const { group, person } = await params;
  const { state, me } = await requireMember(group);
  const member = membersOf(state, group).find(m => m.id === person);
  if (!member) notFound();
  const viewer = state.people.find(p => p.id === me.id)!;
  const account = profileAccount(person, viewer);
  const shared = sharedGroups(state, viewer.email!, person);
  return <>
    {shared.length > 1 && <nav style={{ display: "flex", gap: 16, overflowX: "auto", padding: 16 }}>
      {shared.map(g => <Link key={g.id} aria-current={g.id === group ? "page" : undefined}
        href={"/g/" + g.id + "/personas/" + person}>{g.name}</Link>)}
    </nav>}
    <Screen key={person} posts={postsIn(state, group, me.id)} member={member}>
    {account && <Account {...account} language={viewer.language}
      line={viewer.messages[group]?.line ?? ""} muted={!!viewer.muted?.includes(group)} />}
  </Screen></>;
}
