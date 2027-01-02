"use client";

import { Feedback } from "@/components/ui/feedback";
import { Check, Copy } from "lucide-react";
import { useText } from "../language";
import { useCopy } from "./use-copy";

export function Email({ address }: { address: string }) {
  const { t } = useText();
  const { result, copy } = useCopy(address);

  return (
    <>
      <div className="entry-email">
        <strong>{address}</strong>
        <button onClick={copy} className="entry-icon" aria-label={result === "copied" ? t.copied : t.copy}>
          {result === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
        </button>
      </div>
      {result === "failed" && <Feedback>{t.copyError}</Feedback>}
      {result === "copied" && <span className="sr-only" role="status">{t.copied}</span>}
    </>
  );
}
