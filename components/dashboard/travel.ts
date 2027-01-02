import { useLayoutEffect, useRef } from "react";
import { isDesktop } from "../group/phone-only";

// A group change replaces the dynamic layout. Carry only navigation coordinates
// across that boundary, never the outgoing page or its contents.
let previousPath = "";
let previousIndex: number | undefined;
let sequence = 0;

function entryIndex(): number | undefined {
  const browser = window as Window & { navigation?: { currentEntry?: { index: number } } };
  return browser.navigation?.currentEntry?.index ?? history.state?.placeIndex;
}

export function travelDirection(from: string, to: string, fromIndex: number | undefined, toIndex: number, phone = false) {
  const group = /^\/g\/[^/]+$/.test(to);
  if (!from || from === to) return 0;
  if (phone && group) return -1;
  if (fromIndex !== undefined && fromIndex !== toIndex) return toIndex < fromIndex ? -1 : 1;
  return to === "/" || (group && from.startsWith(to + "/")) ? -1 : 1;
}

// Every page that can lead into a group reports itself, so the next one knows which side it comes from.
export function travel() {
  const path = location.pathname;
  const current = entryIndex();
  const index = current ?? ++sequence;
  if (current === undefined) history.replaceState({ ...history.state, placeIndex: index }, "");
  sequence = Math.max(sequence, index);
  const direction = travelDirection(previousPath, path, previousIndex, index, !isDesktop());
  previousPath = path;
  previousIndex = index;
  return direction;
}

export function useArrival<T extends HTMLElement>(route: string, active = true) {
  const content = useRef<T>(null);
  useLayoutEffect(() => {
    const direction = active && travel();
    if (!direction) return;
    const page = content.current!;
    page.style.setProperty("--step", direction * 18 + "px");
    page.dataset.arrival = page.dataset.arrival === "a" ? "b" : "a";
  }, [route, active]);
  return content;
}
