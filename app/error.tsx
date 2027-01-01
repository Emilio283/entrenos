"use client";

import { useText } from "@/components/language";

export default function ErrorPage() {
  const { t } = useText();
  return (
    <main className="page failed">
      <h1>{t.failed}</h1>
      <p>{t.safe}</p>
      <button className="primary" onClick={() => window.location.reload()}>
        {t.retry}
      </button>
    </main>
  );
}
