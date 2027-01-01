import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/access";
import { currentMembers } from "@/lib/domain/visibility";
import { preferences } from "@/lib/preferences";
import { text } from "@/lib/text";
import styles from "@/components/groups/groups.module.css";
import { Past } from "./past";

async function History() {
  const account = await currentAccount();
  if (!account?.person) redirect("/");
  const { person, state } = account;
  const t = text[(await preferences()).language];
  const groups = state.groups.filter(g => g.people.some(m => m.id === person.id) &&
    !currentMembers(g).some(m => m.id === person.id));
  return <main className={styles.page}>
    <Link href="/">{t.back}</Link>
    <h1>{t.person.past}</h1>
    {groups.map(group => {
      const rows = state.workouts.filter(w => w.createdBy === person.id && w.people.includes(person.id) &&
        w.shares.some(s => s.group === group.id)).map(({ id, type, date }) => ({ id, type, date }));
      return rows.length > 0 && <section key={group.id}>
        <h2>{group.name}</h2>
        <Past group={group.id} rows={rows.sort((a,b) => b.date.localeCompare(a.date))}
          types={group.types.map(type => ({ ...type, photo: null }))} />
      </section>;
    })}
  </main>;
}

export default function Page() {
  return <Suspense><History /></Suspense>;
}
