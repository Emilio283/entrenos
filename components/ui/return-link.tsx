"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { restoreFocus } from "./close-dialog";

type Props = Omit<ComponentProps<typeof Link>, "href" | "ref" | "onNavigate"> & {
  href: string;
  focusKey?: string;
};

export function ReturnLink({ href, focusKey = href, ...props }: Props) {
  const link = useRef<HTMLAnchorElement>(null);
  const current = props["aria-current"];
  useLayoutEffect(() => {
    if (history.state?.returnFocus !== focusKey) return;
    const frame = requestAnimationFrame(() => {
      if (history.state?.returnFocus !== focusKey || !link.current) return;
      const state = { ...history.state };
      delete state.returnFocus;
      history.replaceState(state, "");
      restoreFocus(link.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [focusKey, current]);

  return <Link {...props} ref={link} href={href} onNavigate={() => {
    if (!props.replace && !current) history.replaceState({ ...history.state, returnFocus: focusKey }, "");
  }} />;
}
