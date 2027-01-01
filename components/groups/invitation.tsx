import { localAccounts } from "@/lib/login";
import { preferences } from "@/lib/preferences";
import { text } from "@/lib/text";
import styles from "./groups.module.css";

export async function Invitation({ group, title, signedIn, wrong, error }: {
  group: string; title?: string; signedIn: boolean; wrong: boolean; error: boolean;
}) {
  const { language } = await preferences();
  const labels = text[language];
  const t = labels.groups;
  const query = new URLSearchParams({ group, ...(title && { title }), tried: "1" });
  const auth = new URLSearchParams({ returnTo: "/?" + query });
  const local = localAccounts().length > 0 && !process.env.GOOGLE_CLIENT_ID;
  return <main className={styles.page}>
    <section className={styles.invitation}>
      <h1>{title || labels.brand}</h1>
      {signedIn && <p>{wrong ? t.denied : t.wrong}</p>}
      {error && <p role="alert">{labels.loginError}</p>}
      <a href={(local ? "/?local=1&" : "/api/auth/google?") + auth}>{signedIn ? t.switchAccount : t.login}</a>
    </section>
  </main>;
}
