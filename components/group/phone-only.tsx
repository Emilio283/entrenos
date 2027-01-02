"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const desktop = "(min-width: 900px)";

function subscribe(update: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function isDesktop() {
  return window.matchMedia(desktop).matches;
}

export function useDesktop(server = false) {
  return useSyncExternalStore(
    subscribe,
    isDesktop,
    () => server,
  );
}

export function GroupHome({ phone, wide }: { phone: ReactNode; wide: ReactNode }) {
  return useDesktop(true) ? wide : phone;
}

export function HeaderVariants({ phone, wide }: { phone: ReactNode; wide?: ReactNode }) {
  const desktop = useSyncExternalStore<boolean | null>(subscribe, isDesktop, () => null);
  return <>{desktop !== true && phone}{desktop !== false && wide}</>;
}
