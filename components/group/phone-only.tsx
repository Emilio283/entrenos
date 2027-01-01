"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const phone = "(max-width: 899px)";

function subscribe(update: () => void) {
  const media = window.matchMedia(phone);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function PhoneOnly({ children }: { children: ReactNode }) {
  const matches = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(phone).matches,
    () => false,
  );
  return matches ? children : null;
}
