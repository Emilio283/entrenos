import { redirect } from "next/navigation";
import { Suspense } from "react";
import Loading from "@/app/loading";
import { HomeHeader } from "@/components/groups/home-header";
import styles from "@/components/groups/home.module.css";
import { CreateGroup } from "@/components/groups/wizard";
import { viewerOf } from "@/components/people/viewer";
import { creation, currentAccount } from "@/lib/access";
import { invitesLeft } from "@/lib/domain/groups";
import { groupsOf } from "@/lib/domain/visibility";

async function NewGroup() {
  const account = await currentAccount();
  if (!account || creation(account.state, account.email) !== "open") redirect("/?groups=1");
  const { state, email } = account;
  return <main className={styles.home}>
    <HomeHeader viewer={await viewerOf(account)} />
    <CreateGroup home="/?groups=1" email={email} left={invitesLeft(state, email)} names={groupsOf(state, email).map(group => group.name)} />
  </main>;
}

export default function NewGroupPage() {
  return <Suspense fallback={<Loading />}><NewGroup /></Suspense>;
}
