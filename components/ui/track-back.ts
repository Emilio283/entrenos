"use client";

import { useEffectEvent, useLayoutEffect } from "react";
import { flushSync } from "react-dom";

type Mark = { id: number; page: string; depth: number; previous?: number };
type Layer = Mark & { position: ScrollToOptions; returnScroll?: ScrollToOptions; close?: () => void };

const layers: Layer[] = [];
let sequence = 0;
let leaving = false;
let closing = false;
const waiting = new Set<() => void>();
let returning: Promise<void> | undefined;

// The browser scrolls back to where the layer was opened; undo that before it is painted.
// history.scrollRestoration cannot do it: a link followed from a layer would leave the page on "manual".
function position(): ScrollToOptions {
  return { left: window.scrollX, top: window.scrollY, behavior: "instant" };
}

function keepScroll(point = position()) {
  requestAnimationFrame(() => window.scrollTo(point));
}

function write(layer: Mark, replace = false) {
  const state = {
    ...history.state, overlay: layer.id, overlayPage: layer.page,
    overlayDepth: layer.depth, overlayParent: layer.previous,
  };
  if (replace) history.replaceState(state, "");
  else history.pushState(state, "");
}

function navigation() {
  return (window as Window & { navigation?: {
    currentEntry: { key: string; index: number };
    entries(): { url: string }[];
  } }).navigation;
}

function readMark(state: typeof history.state): Mark | undefined {
  const page = window.location?.href;
  const depth = state?.overlayDepth;
  if (!page || state?.overlayPage !== page || !Number.isSafeInteger(state.overlay) ||
      !Number.isSafeInteger(depth) || depth < 1 || depth >= history.length) return;
  const nav = navigation();
  if (nav?.currentEntry) {
    const entries = nav.entries();
    for (let i = 1; i <= depth; i++) {
      if (entries[nav.currentEntry.index - i]?.url !== page) return;
    }
  }
  return { page, depth, id: state.overlay as number, previous: state.overlayParent as number | undefined };
}

let recovering = false;
const silent = new WeakSet<Event>();

function stepBack(count: number, target?: ScrollToOptions, recovery = false) {
  const page = window.location?.href;
  recovering = recovery;
  let resolve!: () => void;
  returning = new Promise(done => { resolve = done; });
  const timeout = setTimeout(landed, 1000);
  function openWaiting() {
    if (returning) return;
    for (const open of waiting) open();
    waiting.clear();
  }
  function landed(event?: Event) {
    clearTimeout(timeout);
    window.removeEventListener("popstate", landed);
    window.removeEventListener("pagehide", landed);
    returning = undefined;
    recovering = false;
    resolve();
    if (event?.type === "pagehide") {
      window.addEventListener("pageshow", openWaiting, { once: true });
      return;
    }
    if (event) {
      if (recovery) silent.add(event);
      if (window.location?.href === page) keepScroll(target);
    }
    openWaiting();
  }
  window.addEventListener("popstate", landed);
  window.addEventListener("pagehide", landed);
  try {
    if (count === 1 && !recovery) history.back();
    else history.go(-count);
  } catch {
    landed();
  }
}

export function watchLayerHistory() {
  let timer: ReturnType<typeof setTimeout>;
  function cancelInspection() {
    clearTimeout(timer);
  }
  function inspect(event?: PopStateEvent) {
    clearTimeout(timer);
    if (recovering || event && silent.has(event)) return;
    const mark = readMark(event ? event.state : history.state);
    if (!mark) return;
    const key = navigation()?.currentEntry?.key;
    timer = setTimeout(() => {
      if (window.location.href !== mark.page || key !== navigation()?.currentEntry?.key) return;
      if (returning || layers.some(layer => layer.page === mark.page)) return;
      if (history.state?.overlay !== mark.id && (!key || history.state?.overlay != null)) return;
      if (history.state?.overlay == null) write(mark, true);
      stepBack(mark.depth, position(), true);
    });
  }
  inspect();
  window.addEventListener("pagehide", cancelInspection);
  window.addEventListener("popstate", inspect);
  return () => {
    clearTimeout(timer);
    window.removeEventListener("pagehide", cancelInspection);
    window.removeEventListener("popstate", inspect);
  };
}

function back(event: PopStateEvent) {
  if (returning || recovering || silent.has(event)) return;
  const layer = layers.at(-1);
  const close = layer?.close;
  if (!layer || !close || layer.page !== window.location?.href || (event.state ?? history.state)?.overlay !== layer.previous) return;
  const before = position();
  closing = true;
  try {
    flushSync(close);
  } finally {
    closing = false;
  }
  if (layer.close) {
    keepScroll(layer.position);
    // A step opened meanwhile has restored this entry below its own.
    if (layers.at(-1) === layer) write(layer);
    return;
  }
  keepScroll(layer.returnScroll ?? before);
  // Closing may have opened the next layer already.
  layers.splice(layers.indexOf(layer), 1);
  if (!layers.length) window.removeEventListener("popstate", back);
}

export function trackBack(close: () => void, returnScroll?: ScrollToOptions) {
  const page = window.location?.href;
  if (returning) {
    let release: (() => void) | undefined;
    const open = () => {
      if (window.location?.href === page) release = trackBack(close, returnScroll);
    };
    waiting.add(open);
    return () => {
      if (release) release();
      else if (waiting.delete(open)) leaving = false;
    };
  }
  // After a reload history keeps the old numbers: new ones have to be above them.
  sequence = Math.max(sequence, history.state?.overlay ?? 0);
  const top = layers.at(-1)?.page === page ? layers.at(-1) : undefined;
  const reuse = top && !top.close && history.state?.overlay === top.id;
  if (top?.close && history.state?.overlay !== top.id) {
    // Back is already on the entry before this layer; a refresh only erased the mark.
    write(top, !closing);
  }
  const parent = readMark(history.state);
  const restored = top ? undefined : parent;
  const layer: Layer = reuse ? top : {
    ...restored ?? {
      id: ++sequence, page, depth: (parent?.depth ?? 0) + 1,
      previous: history.state?.overlay,
    },
    position: position(),
  };
  layer.close = close;
  layer.returnScroll = returnScroll;
  if (!reuse) {
    if (!restored) write(layer);
    layers.push(layer);
    window.addEventListener("popstate", back);
  }

  function rememberScroll() {
    if (history.state?.overlay === layer.id) layer.position = position();
  }
  window.addEventListener("scroll", rememberScroll);
  return () => {
    window.removeEventListener("scroll", rememberScroll);
    layer.close = undefined;
    queueMicrotask(() => {
      const current = layers.at(-1)?.id;
      let count = 0;
      let target: ScrollToOptions | undefined;
      while (layers.length && !layers.at(-1)?.close) {
        target = layers.pop()?.returnScroll ?? target;
        count++;
      }
      if (!layers.length) window.removeEventListener("popstate", back);
      if (leaving) {
        leaving = false;
        return;
      }
      if (returning || page !== window.location?.href || history.state?.overlay !== current) return;
      if (!count) return;
      stepBack(count, target);
    });
  };
}

// A refresh under way while history moves back makes Next load the whole page again.
export async function afterBack(run: () => void) {
  await new Promise(done => setTimeout(done));
  await returning;
  run();
}

export function closeForLink(close: () => void) {
  leaving = true;
  close();
}

export function useOverlayBack(onClose: () => void, active = true, returnScroll?: ScrollToOptions) {
  const dismiss = useEffectEvent(onClose);
  useLayoutEffect(() => {
    if (active) return trackBack(() => dismiss(), returnScroll);
  }, [active, returnScroll]);
}

// Back shows pages as they were before the person joined this group.
export function refreshAfterLeaving(path: string, refresh: () => void) {
  window.addEventListener("popstate", function left() {
    if (location.pathname === path) return;
    window.removeEventListener("popstate", left);
    setTimeout(refresh);
  });
}
