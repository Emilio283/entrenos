import Loading from "@/app/loading";
import { after } from "next/server";
import { Suspense } from "react";
import { GroupProvider } from "@/components/group/context";
import { GroupShell } from "@/components/dashboard/sidebar";
import { creation, currentAccount, markJoined, requireMember } from "@/lib/access";
import { groupPicture, typesIn } from "@/lib/domain/group-types";
import { groupsOf, historyOf, membersOf } from "@/lib/domain/visibility";
import { updateState } from "@/lib/state";
import { requestTimeZone, today } from "@/lib/today";

async function Group({ params, children }: LayoutProps<"/g/[group]">) {
  const { state, group, me } = await requireMember((await params).group);
  const members = membersOf(state, group.id);
  const account = await currentAccount();
  const initial = account && {
    creation: creation(state, account.email),
    groups: groupsOf(state, account.email).map(group => ({ id: group.id, name: group.name, photo: groupPicture(group) })),
  };
  if (account && !me.joined) after(() => updateState((current) => markJoined(current, account.email)));
  return (
    <GroupProvider
      group={{
        id: group.id,
        name: group.name,
        canSwitch: !!initial && (initial.creation !== "none" || initial.groups.length > 1),
        me,
        members,
        history: historyOf(state, group.id),
        types: typesIn(state, group),
        today: await today(),
        timeZone: await requestTimeZone(),
      }}
    >
      <GroupShell initial={initial ?? undefined}>{children}</GroupShell>
    </GroupProvider>
  );
}

export default function GroupLayout(props: LayoutProps<"/g/[group]">) {
  return <Suspense fallback={<Loading />}><Group {...props} /></Suspense>;
}
