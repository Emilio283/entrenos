"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const desktop = "(min-width: 900px)";

function subscribe(update: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function GroupHome({ phone, wide }: { phone: ReactNode; wide: ReactNode }) {
  const matches = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(desktop).matches,
    () => true,
  );
  return matches ? wide : phone;
}
