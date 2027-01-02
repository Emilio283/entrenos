import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Overlay } from "./overlay";

it.each([[true, 1], [false, 0]])("opens again after the browser closed it only while in use: %s", (active, times) => {
  const showModal = vi.fn();
  function Page() {
    const dialog = Overlay({ active, kind: "panel", title: "People", onClose: vi.fn(), children: null });
    const node = { isConnected: true, open: false, showModal };
    dialog.props.ref.current = node;
    dialog.props.onClose({ currentTarget: node });
    dialog.props.ref.current = null;
    dialog.props.onClose({ currentTarget: node });
    return null;
  }
  renderToStaticMarkup(createElement(Page));
  expect(showModal).toHaveBeenCalledTimes(times);
});

it.each([[true, 1], [false, 0]])("closes on its own cancel only, not on a file window's: own %s", (own, times) => {
  const event = { target: {}, currentTarget: {}, stopPropagation: vi.fn(), preventDefault: vi.fn() };
  if (own) event.target = event.currentTarget;
  const onClose = vi.fn();
  function Page() {
    const { props } = Overlay({ active: true, kind: "panel", title: "Edit", onClose, children: null });
    props.ref.current = { querySelector: () => null, querySelectorAll: () => [] };
    props.onCancel(event);
    return null;
  }
  renderToStaticMarkup(createElement(Page));
  expect(onClose).toHaveBeenCalledTimes(times);
});
