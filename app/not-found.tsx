"use client";

import Link from "next/link";
import { useText } from "@/components/language";
import { Logo } from "@/components/logo";

export default function NotFound() {
  const { t } = useText();
  return <main className="brand-state">
    <Logo /><b>{t.missingPage}</b>
    <Link className="entry-action" href="/">{t.backHome}</Link>
  </main>;
}
