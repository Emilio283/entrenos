import { UndoProvider } from "@/components/ui/undo";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/access";
import { pastGroups } from "./history";
import { Past } from "./past";

async function History() {
  const account = await currentAccount();
  if (!account?.person) redirect("/");
  return <UndoProvider><Past groups={pastGroups(account.state, account.person.id)} /></UndoProvider>;
}

export default function Page() {
  return <Suspense><History /></Suspense>;
}
