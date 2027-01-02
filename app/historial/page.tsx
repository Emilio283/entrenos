import { LeavePage } from "@/components/ui/leave";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/access";
import { pastGroups } from "./history";
import { Past } from "./past";
import { pageTitle } from "@/lib/page-title";

export function generateMetadata() {
  return pageTitle(t => t.person.past);
}

async function History() {
  const account = await currentAccount();
  if (!account?.person) redirect("/");
  return <LeavePage><Past groups={pastGroups(account.state, account.person.id)} /></LeavePage>;
}

export default function Page() {
  return <Suspense><History /></Suspense>;
}
