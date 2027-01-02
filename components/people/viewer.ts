import "server-only";
import { pastGroups } from "@/app/historial/history";
import type { currentAccount } from "@/lib/access";
import { localAccounts } from "@/lib/login";
import { preferences } from "@/lib/preferences";
import type { Viewer } from "./account-menu";

type Account = NonNullable<Awaited<ReturnType<typeof currentAccount>>>;

export async function viewerOf({ state, email, person }: Account, name = ""): Promise<Viewer> {
  const { chosen, theme } = await preferences();
  return {
    name: person?.name ?? name, email, photo: person?.photo ?? null, language: chosen, theme,
    past: !!person && pastGroups(state, person.id).some(group => group.rows.length > 0),
    change: localAccounts().length && !process.env.GOOGLE_CLIENT_ID ? "/?local=1" : "/api/auth/google",
  };
}
