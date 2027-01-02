import { useState } from "react";

export function useCopy(value: string) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
      return true;
    } catch {
      setResult("failed");
      return false;
    }
  }
  return { result, copy };
}
