import { notFound } from "next/navigation";
import { PhoneHeader } from "@/components/groups/home-header";
import home from "@/components/groups/home.module.css";
import { viewerOf } from "@/components/people/viewer";
import { CreateGroup } from "@/components/groups/wizard";
import { creation, currentAccount, requireMember } from "@/lib/access";
import { invitesLeft } from "@/lib/domain/groups";
import { groupsOf } from "@/lib/domain/visibility";
import { pageTitle } from "@/lib/page-title";

export function generateMetadata() {
  return pageTitle(t => t.groups.create);
}

export default async function NewGroupPage({ params }: PageProps<"/g/[group]/nuevo">) {
  const { group } = await params;
  const { state } = await requireMember(group);
  const account = (await currentAccount())!;
  const { email } = account;
  if (creation(state, email) !== "open") notFound();
  return <main className={home.home}>
    <PhoneHeader viewer={await viewerOf(account)} />
    <CreateGroup home={"/g/" + encodeURIComponent(group)} email={email} left={invitesLeft(state, email)}
      names={groupsOf(state, email).map(item => item.name)} />
  </main>;
}
