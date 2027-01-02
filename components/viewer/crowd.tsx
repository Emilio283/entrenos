import { useEffectEvent, useLayoutEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { PeopleRows } from "@/components/day/phone-header";
import { commentOffset, glide } from "@/components/responses/comments";
import { useDisclosure } from "@/components/ui/disclosure";
import type { Member } from "@/lib/domain/types";
import styles from "./viewer.module.css";

export function Crowd({ people, column, top, closing, trigger, dismiss, close, onNavigate }: {
  people: Member[]; column: HTMLDivElement; top: number; closing?: boolean; trigger: RefObject<HTMLElement | null>;
  dismiss: () => void; close: () => void; onNavigate: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const finish = useEffectEvent(close);
  useDisclosure(!closing, list, trigger, dismiss, false);
  useLayoutEffect(() => {
    if (closing) {
      if (column.querySelector("[data-thread]:not([data-people])")) return finish();
      return glide(column, top, () => finish());
    }
    const [title, , second] = list.current!.children;
    return glide(column, column.scrollTop + commentOffset(column.getBoundingClientRect(),
      title.getBoundingClientRect(), second?.getBoundingClientRect()));
  }, [closing, column, top]);
  return createPortal(<div ref={list} className={styles.crowd} data-thread="" data-people="">
    <PeopleRows people={people} onNavigate={onNavigate} />
  </div>, column);
}
