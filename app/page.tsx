import { headers } from "next/headers";
import { Suspense } from "react";
import { Board } from "@/components/board";
import { Entry } from "@/components/entry/entry";
import { currentAccount, requireMember } from "@/lib/access";
import { boardRows } from "@/lib/board";
import { groupsOf, membersOf } from "@/lib/domain/visibility";
import { returnPath } from "@/lib/google";
import { localAccounts } from "@/lib/login";
import { HOME_GROUP } from "@/lib/state";

async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const account = await currentAccount();
  const linked = params.group ?? params.grupo;
  const groupLink = linked === HOME_GROUP;
  const path = typeof params.returnTo === "string"
    ? returnPath(params.returnTo)
    : typeof linked === "string" ? "/?group=" + encodeURIComponent(linked) : "/";
  const groups = account ? groupsOf(account.state, account.email) : [];
  const choose = params.local === "1" && localAccounts().length > 0;
  if (
    !account || choose || (linked && !groupLink) ||
    !groups.some((group) => group.id === HOME_GROUP)
  ) {
    return (
      <Entry
        email={account?.email}
        groupLink={groupLink}
        denied={Boolean(linked) || groups.length > 0}
        choose={choose}
        error={params.error === "login"}
        path={path}
      />
    );
  }
  const access = await requireMember(HOME_GROUP);
  const timeZone = (await headers()).get("x-vercel-ip-timezone") ?? "America/Montevideo";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  return (
    <Board
      people={membersOf(access.state, HOME_GROUP)}
      initialWorkouts={boardRows(access)}
      initialToday={today}
    />
  );
}

export default function Page(props: PageProps<"/">) {
  return <Suspense fallback={null}><Home {...props} /></Suspense>;
}
