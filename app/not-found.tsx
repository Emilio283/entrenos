"use client";

import { Empty } from "@/components/ui/feedback";
import Link from "next/link";
import { useText } from "@/components/language";
import { Logo } from "@/components/logo";

export default function NotFound() {
  const { t } = useText();
  return <main className="brand-state">
    <Logo /><Empty>{t.missingPage}</Empty>
    <Link className="entry-action" href="/">{t.backHome}</Link>
  </main>;
}
