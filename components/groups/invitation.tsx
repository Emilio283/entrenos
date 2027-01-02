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
      return <Entry path="/" choose={false} error={false} explanation={text[language].leftGroup}
        action={{ href: "/?groups=1", label: text[language].person.groups }} />;
    }
  }
  const path = group ? "/?" + new URLSearchParams({ group, ...(title && { title }), tried: "1" }) : "/";
  const explanation = group ? t.noInvitation : wrong ? t.denied : t.wrong;
  return <Entry path={path} title={title} invite={inactive ? undefined : invite} choose={false} error={error}
    explanation={inactive ? t.inactive : signedIn ? explanation : undefined} />;
}
