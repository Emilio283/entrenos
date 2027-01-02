import { Day } from "@/components/day/screen";
import { requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";
import { preferences } from "@/lib/preferences";
import { text } from "@/lib/text";

export async function generateMetadata() {
  const { language } = await preferences();
  const { day, brand } = text[language];
  return { title: day.title + " · " + brand };
}

export default async function ActivityPage({ params }: { params: Promise<{ group: string }> }) {
  const { state, group, me } = await requireMember((await params).group);
  return <Day posts={postsIn(state, group.id, me.id)} />;
}
