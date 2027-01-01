import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  title: "Entrenos",
  description: "Cuántas veces entrenamos en el año.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Entrenos", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f0f3ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1613" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-UY" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
