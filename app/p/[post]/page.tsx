import { Suspense } from "react";
import { redirect } from "next/navigation";
import { UndoProvider } from "@/components/ui/undo";
import { GroupProvider } from "@/components/group/context";
import { currentAccount, requireMember } from "@/lib/access";
import { typesIn } from "@/lib/domain/group-types";
import { postsIn } from "@/lib/domain/posts";
import { postGroup } from "@/lib/domain/share";
import { historyOf, membersOf } from "@/lib/domain/visibility";
import { preferences } from "@/lib/preferences";
import { text } from "@/lib/text";
import { requestTimeZone, today } from "@/lib/today";
import { LinkedPost } from "./linked-post";
import styles from "./page.module.css";

const title = text.es.brand;
export const metadata = { title, openGraph: { title } };

type Props = { params: Promise<{ post: string }> };

async function Content({ params }: Props) {
  const { post } = await params;
  const account = await currentAccount();
  if (!account) redirect("/?returnTo="+encodeURIComponent("/p/"+encodeURIComponent(post)));
  const id = postGroup(account.state, account.email, post);
  if (!id) {
    const { language } = await preferences();
    return <main className={styles.denied}>{text[language].share.denied}</main>;
  }
  const { state, group, me } = await requireMember(id);
  const members = membersOf(state, id);
  const posts = postsIn(state, id, me.id);
  const linked = posts.find(item => item.id === post);
  if (!linked) redirect("/g/"+encodeURIComponent(id)+"/hoy");
  return (
    <GroupProvider group={{
      id, name: group.name, me, members, history: historyOf(state, id),
      types: typesIn(state, group), today: await today(), timeZone: await requestTimeZone(),
    }}>
      <LinkedPost post={linked} day={posts} />
    </GroupProvider>
  );
}

export default function Page(props: Props) {
  return <UndoProvider><Suspense fallback={null}><Content {...props} /></Suspense></UndoProvider>;
}
