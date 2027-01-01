"use server";

import { currentAccount } from "@/lib/access";
import { formerGroups } from "@/app/historial/history";
import { groupsOf, membersOf, workoutsIn } from "@/lib/domain/visibility";
import { countFor } from "@/lib/domain/workouts";
import { today } from "@/lib/today";

export async function settingsGroups(viewer: string) {
  const account = await currentAccount();
  if (!account?.person || account.person.id !== viewer) throw new Error("signed_out");
  const { state, email } = account;
  const year = (await today()).slice(0, 4);
  const past = formerGroups(state, viewer).length > 0;
  const groups = groupsOf(state, email).map(g => ({
    id: g.id, name: g.name, admin: g.admins.includes(viewer),
    faces: membersOf(state, g.id).filter(p => p.id !== viewer).slice(0, 2),
    count: countFor(workoutsIn(state, g.id).filter(w => w.date.startsWith(year)), viewer),
  }));
  return { past, groups };
}
