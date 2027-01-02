import { PreferenceSaves } from "@/components/people/save-notice";
import { PageAccount } from "@/components/page-account";
import { identity, pageAccount } from "@/lib/session";
import type { Metadata, Viewport } from "next";
import Loading from "@/app/loading";
import { Suspense } from "react";
import { BellProvider } from "@/components/bell/bell";
import { currentAccount } from "@/lib/access";
import { invitationsFor } from "@/lib/domain/responses";
import { requestTimeZone, today } from "@/lib/today";
import { LanguageProvider } from "@/components/language";
import { preferences, startupLanguage } from "@/lib/preferences";
import { es } from "@/lib/text/es";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/entry.css";

export const metadata: Metadata = {
  metadataBase: process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? new URL("https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL) : undefined,
  title: es.brand,
  icons: { icon: "/icon.svg" },
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: es.brand, statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#ffbf50", viewportFit: "cover" };

async function Startup() {
  const language = await startupLanguage();
  return <LanguageProvider language={language} theme={null}><Loading /></LanguageProvider>;
}

async function DocumentSettings({ children }: Pick<LayoutProps<"/">, "children">) {
  const { language, theme } = await preferences();
  const account = await currentAccount();
  const content = account ? <BellProvider key={account.person?.id ?? ""} person={account.person?.id ?? ""}
    today={await today()} timeZone={await requestTimeZone()}
    initial={account.person ? invitationsFor(account.state, account.email, account.person.id) : []}>
    <PreferenceSaves person={account.person?.id ?? ""}>{children}</PreferenceSaves>
  </BellProvider> : children;
  const lang = language === "es" ? "es" : "en";
  const scheme = theme === "light" || theme === "dark" ? theme : "";
  const stamp = pageAccount((await identity())?.email);
  const script = `document.documentElement.lang='${lang}';document.documentElement.dataset.theme='${scheme}'`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <PageAccount account={stamp} />
      <LanguageProvider key={stamp} language={language} theme={theme}>{content}</LanguageProvider>
    </>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html suppressHydrationWarning>
      <body>
        <Suspense fallback={<Suspense fallback={null}><Startup /></Suspense>}>
          <DocumentSettings>{children}</DocumentSettings>
        </Suspense>
      </body>
    </html>
  );
}
