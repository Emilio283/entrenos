import { Suspense } from "react";
import { GroupProvider } from "@/components/group/context";
import { UndoProvider } from "@/components/ui/undo";
import { requireMember } from "@/lib/access";
import { membersOf } from "@/lib/domain/visibility";
import { today } from "@/lib/today";

async function Group({ params, children }: LayoutProps<"/g/[group]">) {
  const { state, group, me } = await requireMember((await params).group);
  const members = membersOf(state, group.id);
  return (
    <GroupProvider group={{ id: group.id, name: group.name, me, members, today: await today() }}>
      <UndoProvider>{children}</UndoProvider>
    </GroupProvider>
  );
}

export default function GroupLayout(props: LayoutProps<"/g/[group]">) {
  return <Suspense fallback={null}><Group {...props} /></Suspense>;
}
