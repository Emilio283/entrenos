"use client";

import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";

export default function ErrorPage() {
  const { t } = useText();
  return (
    <main className="entry">
      <section className="entry-content">
        <h1>{t.failed}</h1>
        <p>{t.safe}</p>
        <Button onClick={() => window.location.reload()}>{t.retry}</Button>
      </section>
    </main>
  );
}
