import { Camera } from "@/components/camera/screen";
import { Dashboard } from "@/components/dashboard/screen";
import { requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";
import styles from "./page.module.css";

export default async function GroupPage({ params }: PageProps<"/g/[group]">) {
  const { state, group, me } = await requireMember((await params).group);
  const posts = postsIn(state, group.id, me.id);
  return (
    <>
      <div className={styles.narrow}><Camera posts={posts} /></div>
      <div className={styles.wide}><Dashboard posts={posts} /></div>
    </>
  );
}
