import Link from "next/link";
import { currentAccount } from "@/lib/access";
import { leftGroup } from "@/lib/domain/visibility";
import { Entry } from "../entry/entry";
import { preferences } from "@/lib/preferences";
import { text } from "@/lib/text";

export async function Invitation({ group, invite, title, signedIn, wrong, error, inactive }: {
  group?: string; invite?: string; title?: string; signedIn: boolean; wrong: boolean; error: boolean; inactive?: boolean;
}) {
  const { language } = await preferences();
  const t = text[language].groups;
  if (group && signedIn) {
    const account = await currentAccount();
    if (leftGroup(account?.state.groups.find(g => g.id === group), account?.person?.id)) {
      return <main className="entry"><section className="entry-content">
        <h1>{text[language].leftGroup}</h1>
        <Link href="/?groups=1" className="entry-action">{text[language].person.groups}</Link>
      </section></main>;
    }
  }
  const path = group ? "/?" + new URLSearchParams({ group, ...(title && { title }), tried: "1" }) : "/";
  return <Entry path={path} title={title} invite={inactive ? undefined : invite} denied={false} choose={false} error={error}
    explanation={inactive ? t.inactive : signedIn ? wrong ? t.denied : t.wrong : undefined} />;
}
