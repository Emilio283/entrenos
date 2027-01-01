"use client";

import { useText } from "@/components/language";
import { Logo } from "@/components/logo";

export default function Loading() {
  const { t } = useText();
  return <main className="brand-state" role="status"><Logo /><b>{t.loading}</b></main>;
}
