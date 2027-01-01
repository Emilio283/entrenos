import { Bell, InvitationShortcut, InvitedHome } from "@/components/bell/bell";
import { invitation } from "./api/me/confirm/invitation";
import { identity } from "@/lib/session";
import { membersOf } from "@/lib/domain/visibility";
import { Button } from "@/components/ui/button";
import Image from "next/image";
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
import { groupsOf, workoutsIn } from "@/lib/domain/visibility";
import { countFor } from "@/lib/domain/workouts";
import { returnPath } from "@/lib/google";
import { localAccounts } from "@/lib/login";
import { preferences } from "@/lib/preferences";
import { HOME_GROUP } from "@/lib/state";
import { text } from "@/lib/text";
import { today } from "@/lib/today";

export async function generateMetadata({ searchParams }: PageProps<"/">) {
  const { group, grupo, returnTo } = await searchParams;
  if (group || grupo) return linkMetadata("group");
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
  if (!account && user && !choose) {
    const state = user.state;
    const owner = state.people.find(p => p.email?.toLowerCase() === user.email);
    const group = invitation(state, user.email, path);
    if (!group) return <Entry email={user.email} denied choose={false} error={false} path={path} />;
    if (owner && group) {
      const member = membersOf(state, group.id).find(m => m.id === owner.id)!;
      const count = group.count;
      const t = text[(await preferences()).language].person;
      const photo = owner.photo ?? (!owner.joined && user.picture);
      return <main className={styles.page}>
        <form className={styles.stack} style={{maxWidth: 400, margin: "8vh auto"}} action="/api/me/confirm" method="post">
          <h1>{group.name}</h1>
          {photo && <Image unoptimized className="avatar" src={photo} alt="" width={88} height={88} />}
          <p>{user.email}</p>
          {!owner.joined && count > 0 && <strong>{t.history(count)}</strong>}
          <input type="hidden" name="id" value={owner.id} />
          <input type="hidden" name="returnTo" value={path} />
          <label>{t.name}<input name="name" required pattern=".*\S.*" maxLength={40}
            defaultValue={user.name || member.name} /></label>
          <Button type="submit">{t.enter}</Button>
          {!owner.joined && count > 0 && <button name="reject" formNoValidate>{t.wrong(member.name)}</button>}
        </form><SignOut />
      </main>;
    }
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
  if (!account || choose || linked || (!creator && !groups.length)) {
    const t = text[(await preferences()).language];
    const history = account?.person && !groups.length &&
      <Link className={styles.action} href="/historial">{t.person.past}</Link>;
    const entry = <>{history}<Entry email={account?.email} groupLink={typeof linked === "string" ? linked : undefined}
      denied={!!linked} choose={choose} error={params.error === "login"} path={path} /></>;
    if (!account || choose || linked) return <>{notice}{entry}</>;
    return <>{notice}<InvitedHome fallback={entry}>
      <main className={styles.page} data-invited>
        <div className={styles.row}><h1>{t.brand}</h1><Bell /></div>
        <p>{t.groups.noGroups}</p>
        <InvitationShortcut />
        <footer>{history}<SignOut /></footer>
      </main>
    </InvitedHome></>;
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
      {account.person && <Link href="/historial">{text[language].person.past}</Link>}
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
        <Link className={styles.action} href={"/?manage=" + home.id}>{t.manage} · {home.name}</Link>}
      {creator && <CreateGroup names={groups.map(group => group.name)} />}
    </main>
  );
}

export default function Page(props: PageProps<"/">) {
  return <Suspense fallback={<Loading />}><UndoProvider><Home {...props} /></UndoProvider></Suspense>;
}
