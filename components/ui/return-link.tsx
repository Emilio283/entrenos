"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { restoreFocus } from "./close-dialog";

type Props = Omit<ComponentProps<typeof Link>, "href" | "ref" | "onNavigate"> & {
  href: string;
  focusKey?: string;
};

// A refresh can replace Next's history state. The entry key survives replaceState.
let lastOrigin: { key: string; focusKey: string } | undefined;

function entryKey() {
  const browser = window as Window & { navigation?: { currentEntry?: { key: string } } };
  return browser.navigation?.currentEntry?.key;
}

export function ReturnLink({ href, focusKey = href, ...props }: Props) {
  const link = useRef<HTMLAnchorElement>(null);
  const current = props["aria-current"];
  useLayoutEffect(() => {
    function returning() {
      const marker = history.state?.returnFocus;
      return marker ? marker === focusKey : lastOrigin?.focusKey === focusKey && lastOrigin.key === entryKey();
    }
    if (current || !returning()) return;
    const frame = requestAnimationFrame(() => {
      if (!returning() || !link.current) return;
      lastOrigin = undefined;
      if (history.state?.returnFocus === focusKey) {
        const state = { ...history.state };
        delete state.returnFocus;
        history.replaceState(state, "");
      }
      restoreFocus(link.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [focusKey, current]);

  return <Link {...props} ref={link} href={href} onNavigate={() => {
    if (props.replace || current) return;
    const key = entryKey();
    lastOrigin = key ? { key, focusKey } : undefined;
    history.replaceState({ ...history.state, returnFocus: focusKey }, "");
  }} />;
}
