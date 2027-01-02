"use client";

import { useText } from "@/components/language";
import { Retry } from "@/components/ui/feedback";

export default function ErrorPage() {
  const { t } = useText();
  return (
    <main className="entry">
      <section className="entry-content">
        <h1>{t.failed}</h1>
        <Retry retry={() => window.location.reload()}>{t.safe}</Retry>
      </section>
    </main>
  );
}
