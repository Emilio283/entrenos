"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useText } from "../language";

export function Email({ address, compact }: { address: string; compact: boolean }) {
  const { t } = useText();
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  const label = result === "copied" ? t.copied : t.copy;
  return (
    <>
      <div className="entry-email">
        <strong>{address}</strong>
        {compact && (
          <button onClick={copy} className="entry-icon" aria-label={label}>
            {result === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
          </button>
        )}
      </div>
      {!compact && <button className="entry-action" onClick={copy}>{label}</button>}
      {result === "failed" && <p role="alert">{t.copyError}</p>}
      {result === "copied" && <span className="sr-only" role="status">{t.copied}</span>}
    </>
  );
}
