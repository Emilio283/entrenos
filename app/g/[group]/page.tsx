import { Camera } from "@/components/camera/screen";
import { Dashboard } from "@/components/dashboard/screen";
import { PhoneOnly } from "@/components/group/phone-only";
import { requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";
import styles from "./page.module.css";

export default async function GroupPage({ params }: PageProps<"/g/[group]">) {
  const { state, group, me } = await requireMember((await params).group);
  const posts = postsIn(state, group.id, me.id);
  return (
    <>
      <PhoneOnly><Camera posts={posts} /></PhoneOnly>
      <div className={styles.wide}><Dashboard posts={posts} /></div>
    </>
  );
}
