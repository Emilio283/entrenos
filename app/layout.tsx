import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { Suspense } from "react";
import { LanguageProvider } from "@/components/language";
import { preferences } from "@/lib/preferences";
import { es } from "@/lib/text/es";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/entry.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  title: es.brand,
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: es.brand, statusBarStyle: "default" },
};

export const viewport: Viewport = { viewportFit: "cover" };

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
    <html className={archivo.variable} suppressHydrationWarning>
      <body>
        <Suspense fallback={null}>
          <DocumentSettings>{children}</DocumentSettings>
        </Suspense>
      </body>
    </html>
  );
}
