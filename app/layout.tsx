import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { LanguageProvider } from "@/components/language";
import { preferences } from "@/lib/preferences";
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

async function DocumentSettings({ children }: Pick<LayoutProps<"/">, "children">) {
  const { language, theme } = await preferences();
  const lang = language === "es" ? "es" : "en";
  const scheme = theme === "light" || theme === "dark" ? theme : "";
  const script = `document.documentElement.lang='${lang}';document.documentElement.dataset.theme='${scheme}'`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <LanguageProvider language={language} theme={theme}>{children}</LanguageProvider>
    </>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html suppressHydrationWarning>
      <body>
        <Suspense fallback={null}>
          <DocumentSettings>{children}</DocumentSettings>
        </Suspense>
      </body>
    </html>
  );
}
