import Link from "next/link";
import { privacy } from "@/lib/text/privacy";
import Image from "next/image";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { localAccounts } from "@/lib/login";
import { preferences } from "@/lib/preferences";
import { text } from "@/lib/text";
import { Logo } from "@/components/logo";
import { Email } from "./email";
import { SignOut } from "./sign-out";

function Brand({ name }: { name: string }) {
  return (
    <span className="entry-brand">
      <Logo size={36} />
      {name}
    </span>
  );
}

type Props = {
  children?: React.ReactNode;
  email?: string;
  invite?: string;
  title?: string;
  explanation?: string;
  action?: { href: string; label: string };
  denied: boolean;
  choose: boolean;
  error: boolean;
  path: string;
};

export async function Entry({ children, email, invite, title, explanation, action, denied, choose, error, path }: Props) {
  const { language } = await preferences();
  const t = text[language];
  const accounts = localAccounts();
  const local = accounts.length > 0 && !process.env.GOOGLE_CLIENT_ID;
  const query = new URLSearchParams({ returnTo: path });
  if (invite) query.set("invite", invite);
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
            {invite && <input type="hidden" name="invite" value={invite} />}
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
          {children}
          {denied && <p>{t.ask}</p>}
          {error && <p role="alert">{t.loginError}</p>}
          {denied && <a className="entry-action" href={href}>{t.retryAccount}</a>}
        </section>
      </main>
    );
  }

  return (
    <main className="entry landing" data-invitation={!!(title || explanation || invite) || undefined}>
      <div className="entry-art">
        <Image src="/tipos/natacion.jpg" alt="" fill unoptimized loading="eager" />
      </div>
      <section className="entry-intro">
        <h1><Brand name={t.brand} /></h1>
        {title && <strong>{title}</strong>}
        <p>{explanation || t.intro}</p>
        {error && <p role="alert">{t.loginError}</p>}
        <a className="entry-action" href={action?.href ?? href}>{action?.label ?? (explanation ? t.groups.switchAccount : t.login)}</a>
        <Link className="entry-privacy" href="/privacidad">{privacy[language].title}</Link>
      </section>
    </main>
  );
}
