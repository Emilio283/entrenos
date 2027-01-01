import { pastGroups } from "./historial/history";
import { Bell, InvitationShortcut } from "@/components/bell/bell";
import { invitation } from "./api/me/confirm/invitation";
import { identity } from "@/lib/session";
import { membersOf } from "@/lib/domain/visibility";
import { OpenInvitation, ConfirmProfile } from "@/components/entry/confirm";
import { findInvitation } from "@/lib/domain/invitations";
import Loading from "@/app/loading";
import { linkMetadata } from "@/lib/preview";
import { DepartureUndo } from "@/components/groups/undo";
import { receipt } from "./g/[group]/admin/changes";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Choices } from "@/components/groups/choices";
import { Entry } from "@/components/entry/entry";
import { SignOut } from "@/components/entry/sign-out";
import { CreateGroup } from "@/components/groups/editor";
import { Invitation } from "@/components/groups/invitation";
import { UndoProvider } from "@/components/ui/undo";
import { Management } from "@/components/groups/management";
import styles from "@/components/groups/groups.module.css";
import { currentAccount } from "@/lib/access";
import { canCreate, soleGroup } from "@/lib/domain/groups";
import { groupsOf, hasInvitation, workoutsIn } from "@/lib/domain/visibility";
import { countFor } from "@/lib/domain/workouts";
import { returnPath } from "@/lib/google";
import { localAccounts } from "@/lib/login";
import { preferences } from "@/lib/preferences";
import { HOME_GROUP, readState } from "@/lib/state";
import { text } from "@/lib/text";
import { today } from "@/lib/today";

export async function generateMetadata({ searchParams }: PageProps<"/">) {
  const { group, grupo, returnTo, invite } = await searchParams;
  if (group || grupo || invite) return linkMetadata("group");
  if (typeof returnTo === "string" && returnTo.startsWith("/p/")) return linkMetadata("workout");
  return {};
}

async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const account = await currentAccount();
  const change = account && typeof params.undo === "string" ? receipt(account.state, params.undo) : null;
  const notice = change && change.email === account?.email
    ? <DepartureUndo token={change.token} /> : null;
  const linked = params.group ?? params.grupo;
  const path = typeof params.returnTo === "string"
    ? returnPath(params.returnTo)
    : typeof linked === "string" ? "/?group=" + encodeURIComponent(linked) : "/";
  const choose = params.local === "1" && localAccounts().length > 0;
  const user = await identity();
  const invite = typeof params.invite === "string" ? params.invite : undefined;
  if (invite && !choose) {
    const state = user?.state ?? await readState();
    const found = findInvitation(state, invite);
    if (user && found?.invite.email === user.email) {
      return <OpenInvitation id={invite} profile={!found.person.name} />;
    }
    const accepted = user && groupsOf(state, user.email).find(g =>
      g.people.some(m => m.id === user.person?.id && m.accepted === invite));
    if (accepted) redirect("/g/" + encodeURIComponent(accepted.id));
    return <Invitation invite={invite} title={found?.group.name} inactive={!found} signedIn={!!user}
      wrong={params.tried === "1" && !user?.person?.name} error={params.error === "login"} />;
  }
  if (!account && user && !choose) {
    const state = user.state;
    const owner = user.person;
    const group = invitation(state, user.email, path);
    if (user.invite && !findInvitation(state, user.invite, user.email) && !group && !hasInvitation(state, user.email))
      return <Invitation inactive signedIn wrong={false} error={false} />;
    if (!owner || (!group && !hasInvitation(state, user.email)))
      return <Entry email={user.email} denied choose={false} error={false} path={path} />;
    const member = group && membersOf(state, group.id).find(m => m.id === owner.id);
    return <ConfirmProfile id={owner.id} email={user.email} path={path} initial={user.name || member?.name || ""}
      picture={owner.photo ?? (!owner.joined && user.picture || null)}
      history={!owner.joined && member && group?.count ? { count: group.count, name: member.name } : undefined} />;
  }
  const groups = account ? groupsOf(account.state, account.email) : [];
  const creator = !!account && canCreate(account.email, process.env.GROUP_CREATORS);
  const home = creator ? account?.state.groups.find(group => group.id === HOME_GROUP && !group.deleted && !group.admins.length) : undefined;
  if (account && !choose) {
    if (home && (params.manage === home.id || (linked === home.id && !groups.includes(home)))) {
      return <Management id={home.id} />;
    }
    const target = linked ? groups.find(group => group.id === linked)
      : params.groups ? null : soleGroup(groups, home);
    if (target) redirect("/g/" + target.id + (linked && groups.length > 1 ? "?welcome=1" : ""));
  }
  if (!choose && typeof linked === "string" && linked) {
    return <Invitation group={linked} signedIn={!!account} wrong={params.tried === "1"}
      title={typeof params.title === "string" ? params.title.slice(0, 40) : undefined} error={params.error === "login"} />;
  }
  const history = account?.person && pastGroups(account.state, account.person.id).some(g => g.rows.length > 0);
  if (!account || choose || linked || (!creator && !groups.length)) {
    const t = text[(await preferences()).language];
    if (!account?.person?.name || choose || linked) return <>{notice}
      <Entry email={account?.email} invite={invite} denied={!!linked} choose={choose}
        error={params.error === "login"} path={path} /></>;
    return <>{notice}
      <main className={styles.page} data-invited>
        <div className={styles.row}><h1>{t.brand}</h1><Bell /></div>
        <p>{t.groups.noGroups}</p>
        <InvitationShortcut />
        <footer>{history && <Link href="/historial">{t.person.past}</Link>}<SignOut /></footer>
      </main>
    </>;
  }
  const { language } = await preferences();
  const t = text[language].groups;
  const year = (await today()).slice(0, 4);
  return (
    <main className={styles.page}>
      {notice}
      <div className={styles.row}><h1>{t.title}</h1><Bell /><SignOut /></div>
      {!groups.length && <><p>{t.noGroups}</p><InvitationShortcut /></>}
      <p>{account.email}</p>
      {history && <Link href="/historial">{text[language].person.past}</Link>}
      {account.person && <Choices year={year} person={account.person.id} groups={groups.map(group => {
        const workouts = workoutsIn(account.state, group.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const viewer = account.person!.id;
        return {
          id: group.id, name: group.name,
          count: countFor(workouts.filter(item => item.date.startsWith(year)), viewer),
          photo: workouts.flatMap(item => item.photos).find(photo => !photo.once)?.id,
          activity: workouts.filter(item => item.createdBy !== viewer).map(item => Date.parse(item.createdAt)),
        };
      })} />}
      {home && !groups.includes(home) &&
        <Link className={`${styles.action} ${styles.manage}`} href={"/?manage=" + home.id}>{t.manage} · {home.name}</Link>}
      {creator && <CreateGroup names={groups.map(group => group.name)} />}
    </main>
  );
}

export default function Page(props: PageProps<"/">) {
  return <Suspense fallback={<Loading />}><UndoProvider><Home {...props} /></UndoProvider></Suspense>;
}
