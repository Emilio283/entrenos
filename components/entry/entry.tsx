import Image from "next/image";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { localAccounts } from "@/lib/login";
import { preferences } from "@/lib/preferences";
import { text } from "@/lib/text";
import weights from "@/scripts/sample-photos/kettlebell.jpg";
import pool from "@/scripts/sample-photos/pool.jpg";
import climbing from "@/scripts/sample-photos/climbing-holds.jpg";
import { Email } from "./email";
import { SignOut } from "./sign-out";

function Brand({ name }: { name: string }) {
  return (
    <span className="entry-brand">
      <span aria-hidden><i /><i /><i /></span>
      {name}
    </span>
  );
}

type Props = {
  email?: string;
  groupLink: boolean;
  denied: boolean;
  choose: boolean;
  error: boolean;
  path: string;
};

export async function Entry({ email, groupLink, denied, choose, error, path }: Props) {
  const { language } = await preferences();
  const t = text[language];
  const accounts = localAccounts();
  const local = accounts.length > 0 && !process.env.GOOGLE_CLIENT_ID;
  const query = new URLSearchParams({ returnTo: path });
  const href = local ? "/?local=1&" + query : "/api/auth/google?" + query;

  if (choose && accounts.length) {
    return (
      <main className="entry">
        <nav>
          <a className="entry-icon" href={path} aria-label={t.back}><ArrowLeft aria-hidden /></a>
        </nav>
        <section className="entry-content">
          <h1>{t.examples}</h1>
          <form action="/api/auth/local" method="post" className="entry-accounts">
            <input type="hidden" name="returnTo" value={path} />
            {accounts.map((account) => (
              <button key={account} name="email" value={account}>
                {account}<ChevronRight aria-hidden />
              </button>
            ))}
          </form>
        </section>
      </main>
    );
  }

  if (email) {
    return (
      <main className="entry">
        <nav><Brand name={t.brand} /><SignOut /></nav>
        <section className="entry-content">
          <h1>{denied ? t.denied : t.empty}</h1>
          {!denied && <p>{t.invite}</p>}
          <Email address={email} compact={denied} />
          {denied && <p>{t.ask}</p>}
          {error && <p role="alert">{t.loginError}</p>}
          {denied && <a className="entry-action" href={href}>{t.retryAccount}</a>}
        </section>
      </main>
    );
  }

  return (
    <main className="entry landing">
      <div className="entry-art" aria-hidden>
        {[weights, pool, climbing].map((image) => (
          <div key={image.src}>
            <Image src={image} alt="" fill unoptimized loading="eager" />
          </div>
        ))}
      </div>
      <section className="entry-intro">
        <h1><Brand name={t.brand} /></h1>
        <p>{groupLink ? t.groupIntro(t.brand) : t.intro}</p>
        {error && <p role="alert">{t.loginError}</p>}
        <a className="entry-action" href={href}>{t.login}</a>
      </section>
    </main>
  );
}
